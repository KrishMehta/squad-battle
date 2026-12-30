import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput, type Input, type Setup } from '../src/contracts';
import { labelText } from '../src/controls';
import { advanceMatch } from '../src/mats/combat';
import { startHold } from '../src/mats/grip';
import { matHud, matResult } from '../src/mats/hud';
import { match, range, setSparring, startMatch, type Match } from '../src/mats/match';

const dt = 1 / 120;
const setup: Setup = { mode: 'story', difficulty: 'standard', rider: 1, seed: 32 };
const guidance = { tutorials: true, immersive: false };
const quiet = () => {};

function advance(s: Match, frames: number, input: Input = idleInput()) {
  for (let i = 0; i < frames; i++) {
    advanceMatch(s, dt, input);
    input.pressed.clear();
  }
}

function faceOff() {
  const s = match(setup);
  s.phase = 'fight';
  const [p, a] = s.players;
  Object.assign(p, { x: 0, z: 0.45, yaw: 0 });
  Object.assign(a, { x: 0, z: -0.45, yaw: Math.PI, aim: Math.PI });
  return s;
}

test('Simple sparring turns a tap at the opening bell into one measured step and strike', () => {
  const s = match(setup);
  const [p, a] = s.players;
  const tap = idleInput();
  tap.pressed.add('strike');
  assert.ok(s.simple && range(p, a) > 3);
  advance(s, 28, tap);
  assert.ok(p.vz < 0 && !p.move);
  assert.equal(s.pending, 'strike');
  const restored = startMatch({ ...setup, restored: JSON.parse(JSON.stringify(s)) });
  advance(s, 139);
  advance(restored, 139);
  assert.deepEqual(s, restored);
  assert.equal(p.serial, 1);
  assert.equal(p.touches, 1);
  assert.ok(a.balance < 100);

  const retreat = match(setup);
  retreat.phase = 'fight';
  retreat.players[1].stunned = 2;
  tap.held.add('strike');
  tap.y = -1;
  advance(retreat, 90, tap);
  assert.ok(range(...retreat.players) > 3.28);
  assert.equal(retreat.players[0].serial, 0);
});

test('One button guards a whole wind-up and the other counters, even while guard is held', () => {
  const s = faceOff();
  const [p, a] = s.players;
  Object.assign(a, { move: 'heavy', age: 0.26, wind: 0.95, duration: 1.59 });
  const warning = matHud(s, guidance);
  assert.equal(warning.timing?.action, 'guard');
  assert.match(labelText(warning.prompt!, 'mats', 'keys'), /Shift/);
  assert.match(labelText(warning.prompt!, 'mats', 'touch'), /Guard/);
  assert.match(labelText(warning.prompt!, 'mats', 'pad'), /LT/);
  assert.equal(matHud(s, { ...guidance, tutorials: false }).timing, undefined);
  const button = idleInput();
  button.pressed.add('guard');
  advance(s, 84, button);
  assert.ok(a.blocked && p.counter > 1 && p.balance > 93);
  const reply = matHud(s, guidance);
  assert.equal(reply.timing?.action, 'strike');
  assert.match(labelText(reply.prompt!, 'mats', 'keys'), /J/);
  assert.match(labelText(reply.prompt!, 'mats', 'pad'), /A/);
  button.held.add('guard');
  button.pressed.add('strike');
  advance(s, 1, button);
  assert.ok(p.riposte);
  assert.equal(matHud(s, guidance).timing, undefined);
  advance(s, 52, button);
  assert.equal(p.counters, 1);
  assert.ok(a.balance < 70);
});

test('Guard alone breaks a clinch or saves the lock without erasing a completed takedown', () => {
  for (const phase of ['tie', 'pin'] as const) {
    const s = faceOff();
    s.bout = 3;
    s.players[0].balance = 12;
    startHold(s, s.players[1], quiet);
    s.phase = phase;
    const hud = matHud(s, guidance);
    assert.match(hud.prompt!, /Hold \{guard\} to escape/);
    const guard = idleInput();
    guard.held.add('guard');
    advance(s, 200, guard);
    assert.equal(s.record.escapes, 1);
    assert.equal(s.phase, phase === 'tie' ? 'fight' : 'rise');
    assert.equal(s.finish, phase === 'tie' ? null : 'Takedown');
    assert.equal(s.players[1].falls, phase === 'tie' ? 0 : 1);
  }
});

test('A tired rider can hold Strike through the throw and lock without steering', () => {
  const s = faceOff();
  s.bout = 3;
  const [p, a] = s.players;
  p.stamina = 13;
  a.balance = 22;
  a.stunned = 0.75;
  const strike = idleInput();
  strike.held.add('strike');
  advance(s, 70, strike);
  assert.equal(s.phase, 'tie');
  assert.match(matHud(s, guidance).prompt!, /\{strike\} to throw/);
  advance(s, 320, strike);
  assert.equal(s.phase, 'pin');
  assert.match(matHud(s, guidance).prompt!, /\{strike\} to lock/);
  advance(s, 380, strike);
  assert.equal(s.finish, 'Leg lock');
  assert.equal(p.throws, 1);
  assert.equal(s.leader, 0);
});

test('An old mid-bout save adopts the current style without changing the score or restarting', () => {
  const s = faceOff();
  s.players[0].falls = 2;
  s.clock = 14;
  const legacy = JSON.parse(JSON.stringify(s));
  delete legacy.simple;
  delete legacy.guardTap;
  assert.deepEqual(startMatch({ ...setup, restored: legacy }), s);
  const classic = startMatch({ ...setup, restored: legacy }, false);
  assert.equal(classic.simple, false);
  assert.equal(classic.players[0].falls, 2);
  assert.equal(classic.clock, 14);
  classic.pending = 'grapple';
  classic.buffered = 0.12;
  setSparring(classic, true);
  assert.deepEqual(classic, s);
});

// A beginner reads only the visible cue, reacts a few tenths of a second
// later and never touches a direction, an advanced attack or a difficulty setting.
function followPrompts(options: Setup, lag: number) {
  const s = match(options);
  const input = idleInput();
  const delayed: ('guard' | 'strike')[] = [];
  for (let i = 0; i < 7800 && s.phase !== 'done'; i++) {
    const { timing } = matHud(s, guidance);
    delayed.push(timing?.action ?? 'strike');
    const next = delayed.length > lag ? delayed.shift()! : 'strike';
    if (!input.held.has(next)) {
      input.held.clear();
      input.held.add(next);
      input.pressed.add(next);
    }
    advance(s, 6, input);
  }
  assert.equal(s.phase, 'done');
  return s;
}

test('Story and Practice can win all four bouts with only two buttons and a 450 ms reaction', () => {
  for (const mode of ['story', 'practice'] as const) {
    for (const seed of [1, 8, 32]) {
      const s = followPrompts({ ...setup, mode, seed }, 9);
      assert.deepEqual(s.results.map(b => b.winner), [0, 0, 0, 0]);
      assert.equal(matResult(s).rank, 3);
      assert.ok(s.record.counters > 0);
      assert.equal(s.results[3].finish, 'Leg lock');
      assert.ok(s.elapsed < 210);
    }
  }
});

test('A held strike works on Guided while Expert rewards responding to attacks', () => {
  const strike = idleInput();
  strike.held.add('strike');
  const guided = match({ ...setup, difficulty: 'guided' });
  const expert = match({ ...setup, mode: 'challenge' });
  advance(guided, 120 * 300, strike);
  advance(expert, 120 * 450, strike);
  assert.equal(guided.results.length, 4);
  assert.ok(guided.results.every(r => r.winner === 0));
  assert.ok(expert.results.some(r => r.winner === 1));
  const defended = followPrompts({ ...setup, mode: 'challenge' }, 4);
  assert.ok(defended.results.every(r => r.winner === 0));
});
