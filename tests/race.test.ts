import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { idleInput, type Setup } from '../src/contracts';
import { raceHud } from '../src/race/hud';
import { Race, takeoff } from '../src/race/race';
import { landingTime, motion, recoveryTime } from '../src/race/recovery';
import { finish, legs, sectors } from '../src/race/route';
import { bridgeHit, RaceTerrain, span, towers } from '../src/race/terrain';
import { wrap } from '../src/sim/course';
import { STEP } from '../src/sim/flight';
import { bearing, Ground, translate } from '../src/sim/land';

const samples = (name: string) => new Int16Array(new Uint8Array(readFileSync('public/world/' + name + '.bin')).buffer);
const land = new RaceTerrain(new Ground(samples('valley')), samples('relief'));
const setup: Setup = { mode: 'story', rider: 0, seed: 145, difficulty: 'standard' };

function fly(opts: Setup, cuts: boolean, pace: boolean) {
  const events: string[] = [];
  const saves: number[] = [], announced: number[] = [];
  const race = new Race(land, opts, cue => events.push(cue), (announce = true) => {
    saves.push(race.s.gate);
    if (announce) announced.push(race.s.gate);
  });
  const input = idleInput();
  input.held.add('follow');
  let previous = 0;
  for (let i = 0; i < 120 * 1050 && !race.result; i++) {
    const s = race.s;
    if (cuts && s.gate !== previous && legs[s.gate].cut) input.pressed.add('use');
    previous = s.gate;
    if (pace) {
      if (s.grip > 0.33 && s.f.effort > 0.24 && s.f.pitch > -0.21) input.held.add('surge');
      else input.held.delete('surge');
      if (s.grip <= 0.33) input.held.add('brace');
      else input.held.delete('brace');
    }
    race.step(input);
    input.pressed.clear();
  }
  assert.ok(race.result?.won, 'Failed at ' + race.s.gate + ' ' + race.result?.title);
  assert.equal(race.s.gate, finish);
  assert.ok(saves.length >= 40);
  assert.ok(announced.length > 1 && announced.length < saves.length / 2);
  assert.deepEqual(announced, saves.filter(gate => sectors.some(s => s.from === gate)));
  return { race, events };
}

test('Pace and route choice affect the clock, placement and grip on a complete race', () => {
  const { race: regular, events } = fly(setup, false, false);
  const { race: fast } = fly(setup, true, true);
  assert.equal(fast.s.cuts, 7);
  assert.equal(regular.s.cuts, 0);
  assert.ok(regular.s.time > 9 * 60 && regular.s.time < 12 * 60);
  assert.ok(fast.s.time < regular.s.time);
  assert.ok(fast.result!.rank! < regular.result!.rank!);
  assert.ok(regular.s.falls > fast.s.falls);
  assert.equal(events.filter(e => e === 'catch').length, regular.s.falls);
  for (const name of ['mount', 'takeoff', 'horn', 'gate', 'fall', 'strain']) assert.ok(events.includes(name));
});

test('The challenge and alternate mount both clear the narrower line', () => {
  for (const [mode, rider] of [['challenge', 0], ['practice', 10]] as const) {
    const { race } = fly({ ...setup, mode, rider }, true, true);
    assert.equal(race.s.f.index, rider);
    assert.ok(race.s.cuts >= 6);
    assert.ok(race.raceTime < race.deadline);
  }
});

test('The horn counts down to control without starting the judges’ clock', () => {
  const race = new Race(land, setup);
  const prefs = { tutorials: true, immersive: false };
  const input = idleInput();
  const countdown = new Set<string>();
  while (race.launching) {
    const display = raceHud(race, prefs);
    if (display.stat) {
      countdown.add(display.stat);
      assert.match(display.detail!, /m\/s$/);
      assert.equal(raceHud(race, { ...prefs, immersive: true }).stat, undefined);
    }
    assert.equal(race.raceTime, 0);
    race.step(input);
  }
  assert.deepEqual([...countdown], ['Horn in 3', 'Horn in 2', 'Horn in 1']);
  assert.match(raceHud(race, prefs).stat!, /\/ 24$/);
});

test('Skipping the summit keeps exactly the same physical start', () => {
  const race = new Race(land, setup), skip = new Race(land, setup);
  const input = idleInput();
  while (race.launching) race.step(input);
  input.pressed.add('confirm');
  skip.step(input);
  assert.deepEqual(skip.s, race.s);
  assert.equal(skip.s.intro, takeoff);
  assert.equal(skip.s.time, 0);
});

test('The catch follows a continuous descent, then restores the seat', () => {
  const sample = (time: number) => motion({ time, side: -1, room: 1 }, 200);
  assert.equal(sample(0).dip, 0);
  assert.ok(sample(1).separation > 5);
  assert.ok(sample(1).lateral < -4);
  assert.ok(Math.abs(sample(landingTime).separation) < 1e-8);
  const delta = 0.0001;
  const left = (sample(landingTime).dip - sample(landingTime - delta).dip) / delta;
  const right = (sample(landingTime + delta).dip - sample(landingTime).dip) / delta;
  assert.ok(Math.abs(right - left) < 0.02);
  assert.ok(Math.abs(sample(recoveryTime).dip) < 1e-8);
});

test('A restored fall lands exactly once and preserves the preceding gate', () => {
  const live = new Race(land, setup);
  const input = idleInput();
  input.held.add('follow');
  input.held.add('surge');
  for (let n = 0; n < 120 * 250 && !live.s.fall; n++) live.step(input);
  assert.ok(live.s.fall);
  const events: string[] = [];
  const resume = new Race(land, { ...setup, restored: JSON.parse(JSON.stringify(live.s)) }, e => events.push(e));
  input.held.delete('surge');
  for (let n = 0; n < 120 * 6; n++) {
    live.step(input);
    resume.step(input);
  }
  assert.deepEqual(resume.s, live.s);
  assert.equal(events.filter(e => e === 'catch').length, 1);
  assert.equal(live.s.fall, null);
  assert.equal(live.s.penalty, 3);
});

test('The last gate waits for a catch and counts its penalty even after reloading', () => {
  const events: string[] = [];
  const race = new Race(land, setup, cue => events.push(cue)), input = idleInput();
  const last = legs[finish].outside;
  Object.assign(race.s, { gate: finish, intro: takeoff, time: 568, grip: 0, falls: 1 });
  race.s.fall = { room: 1, time: 0.2, side: 1 };
  Object.assign(race.s.f, translate(last, last.yaw, -6), { yaw: last.yaw, speed: 29 });
  race.step(input);
  assert.equal(race.result, undefined);
  assert.ok(race.s.fall.crossedFinish);
  const restored = JSON.parse(JSON.stringify(race.s));
  const next = new Race(land, { ...setup, restored }, cue => events.push(cue));
  for (let i = 0; i < 120 * 5 && !next.result; i++) next.step(input);
  assert.ok(next.result?.won);
  assert.equal(next.s.fall, null);
  assert.equal(next.s.precise, 1);
  assert.equal(next.s.penalty, 3);
  assert.deepEqual(events.filter(e => e === 'gate' || e === 'catch'), ['gate', 'catch']);
});

test('The deck, tower and deadline end an attempt independently', () => {
  const input = idleInput();
  const ready = () => {
    const r = new Race(land, setup);
    r.s.intro = takeoff;
    return r;
  };
  const bridge = ready();
  Object.assign(bridge.s.f, { x: span.x, y: span.y, z: span.z, speed: 30 });
  assert.equal(bridgeHit(span.x, span.y - 27, span.z, 3), false);
  bridge.step(input);
  assert.equal(bridge.result?.title, 'The bridge');
  const strike = ready();
  Object.assign(strike.s.f, towers[0], { speed: 47 });
  strike.step(input);
  assert.equal(strike.result?.title, 'Ground strike');
  const late = ready();
  late.s.time = late.deadline - STEP * 0.5;
  late.step(input);
  assert.equal(late.result?.won, false);
  assert.equal(late.result?.title, 'The gates have closed');
});

test('Manual roll and inverted lift still override guidance', () => {
  const race = new Race(land, setup), inverted = new Race(land, setup);
  const input = idleInput();
  input.pressed.add('skip');
  race.step(input);
  inverted.step(input);
  input.pressed.clear();
  input.held.add('follow');
  input.x = -1;
  for (let i = 0; i < 70; i++) {
    input.y = 1;
    race.step(input);
    input.y = -1;
    inverted.step(input, true);
  }
  assert.deepEqual(race.s.f, inverted.s.f);
  assert.ok(race.s.f.roll < -0.8 && race.s.f.pitch < -0.45);
});

test('A keyboard pilot can clear the entire outside course without flight guidance', () => {
  const race = new Race(land, setup), input = idleInput();
  input.pressed.add('skip');
  race.step(input);
  input.pressed.clear();
  // Sample the same manoeuvres available on the keys every 260 ms. Do
  // not feed analogue corrections to either control between decisions.
  const direction = (n: number, tolerance: number) => Math.abs(n) > tolerance ? Math.sign(n) : 0;
  for (let i = 0; i < 120 * 900 && !race.result; i++) {
    if (!(i % 31)) {
      const { f, grip } = race.s, gate = race.next;
      const turn = wrap(bearing(f, gate) - f.yaw);
      input.x = direction(turn - f.roll * 0.1, 0.07);
      input.y = -direction(gate.y - (f.y + f.climb * 0.4), 10);
      input.held.clear();
      if (grip < 0.3) input.held.add('brace');
      if (Math.abs(turn) > 1.24) input.held.add('brake');
      if (f.effort > 0.3 && grip > 0.43 && Math.abs(turn) < 0.68 && gate.y > f.y - 24) {
        input.held.add('surge');
      }
    }
    race.step(input);
  }
  assert.ok(race.result?.won);
  assert.equal(race.s.assisted, false);
  assert.equal(race.s.gate, finish);
  assert.ok(race.s.time < 12 * 60);
});
