import assert from 'node:assert/strict';
import { test } from 'node:test';

import { idleInput, type Input, type Setup } from '../src/contracts';
import { advanceMatch } from '../src/mats/combat';
import { edge, gymObstacles } from '../src/mats/floor';
import { startHold } from '../src/mats/grip';
import { matHud, matResult } from '../src/mats/hud';
import { bouts, face, match, radius, riderFor, startMatch, type Match } from '../src/mats/match';

const dt = 1 / 120;
const options: Setup = { mode: 'story', difficulty: 'standard', seed: 32, rider: 8 };
const quiet = () => {};

function steps(s: Match, count: number, input: Input = idleInput()) {
  for (let i = 0; i < count; i++) {
    advanceMatch(s, dt, input);
    input.pressed.clear();
  }
}

function opening() {
  const s = match(options, false);
  s.phase = 'fight';
  const [p, a] = s.players;
  Object.assign(p, { x: 0, z: 0.471, yaw: 0 });
  Object.assign(a, { x: 0, z: -0.471, yaw: Math.PI });
  a.stunned = 0.81;
  return s;
}

test('The four riders enter in order, with Liam deciding against Second Wing', () => {
  const s = match(options);
  const order: number[] = [];
  for (let i = 0; i < 110000 && s.phase !== 'done'; i++) {
    if (s.bout === order.length) order.push(riderFor(s));
    advanceMatch(s, dt, idleInput());
  }
  assert.deepEqual(order, [1, 2, 3, 10]);
  assert.equal(bouts[s.bout].wing, 'Second Wing');
  assert.equal(s.results.length, 4);
  assert.equal(s.results[3].winner, 1);
  assert.equal(matResult(s).rank, 7);
  assert.equal(s.phase, 'done');
  for (let i = 0; i <= 10; i++) {
    const practice = match({ ...options, mode: 'practice', rider: i });
    for (let b = 0; b < 4; b++) {
      practice.bout = b;
      assert.equal(riderFor(practice), i);
    }
  }
});

test('The mat and door lanes stay clear of the gym furniture', () => {
  assert.ok(gymObstacles.length > 20);
  for (const o of gymObstacles) {
    assert.ok(Math.abs(o.x) - o.w / 2 >= 1.8 - 1e-6);
    assert.ok(Math.abs(o.x) - o.w / 2 > 5 || Math.abs(o.z) - o.d / 2 > 5);
    assert.ok(o.w > 0 && o.d > 0 && o.h > 0);
  }
});

test('Classic strikes consume stamina, need reach and cannot repeat just by holding', () => {
  const near = opening();
  const far = match(options, false);
  far.phase = 'fight';
  const input = idleInput();
  input.held.add('strike');
  input.pressed.add('strike');
  steps(near, 90, input);
  assert.equal(near.players[0].serial, 1);
  assert.equal(near.players[0].touches, 1);
  assert.ok(near.players[0].stamina < 100);
  assert.ok(near.players[1].balance < 100);

  input.pressed.add('strike');
  steps(far, 32, input);
  assert.equal(far.players[0].touches, 0);
  assert.ok(far.players[0].opened > 0);
  assert.equal(far.players[1].balance, 100);

  const tired = opening();
  tired.players[0].stamina = 3;
  input.pressed.add('heavy');
  steps(tired, 1, input);
  assert.equal(tired.players[0].move, null);
});

test('A late guard parries, while a committed sidestep earns a counter', () => {
  const trials = [opening(), opening(), opening()];
  for (const s of trials) {
    const a = s.players[1];
    Object.assign(a, { stunned: 0, move: 'heavy', age: 0.43, wind: 0.57, duration: 1.219, aim: Math.PI });
  }
  const guard = idleInput();
  guard.held.add('guard');
  steps(trials[0], 20, guard);
  const slip = idleInput();
  slip.pressed.add('evade');
  slip.x = 1;
  steps(trials[1], 20, slip);
  steps(trials[2], 20);
  assert.equal(trials[0].players[0].parries, 1);
  assert.equal(trials[1].players[0].dodges, 1);
  for (const s of trials.slice(0, 2)) {
    assert.ok(s.players[0].counter > 0);
    assert.equal(s.players[0].balance, 100);
  }
  assert.ok(trials[2].players[0].balance < 90);
});

test('Fighting back toward the chalk can cost the fall', () => {
  const s = opening();
  const [p, a] = s.players;
  p.z = edge - 0.02;
  a.z = p.z - 0.93;
  p.recoil = 3.8;
  advanceMatch(s, dt, idleInput());
  assert.equal(s.finish, 'Push out');
  assert.equal(a.falls, 1);
  assert.ok(radius(p) <= edge + 1e-6);
  steps(s, 487);
  assert.equal(s.phase, 'fight');
  assert.equal(s.checkpoints, 1);
});

test('Control, leverage and fatigue determine a throw and leg lock across a saved grapple', () => {
  const s = opening();
  s.bout = 3;
  const [p, a] = s.players;
  a.balance = 11;
  a.stamina = 19;
  const input = idleInput();
  input.pressed.add('grapple');
  input.held.add('grapple');
  steps(s, 54, input);
  assert.equal(s.phase, 'tie');
  input.x = s.hold.turn;
  input.y = 0.49;
  steps(s, 72, input);
  const replay = startMatch({ ...options, restored: JSON.parse(JSON.stringify(s)) }, false);
  assert.notEqual(replay.players, s.players);
  for (let i = 0; i < 1260 && s.phase !== 'award'; i++) {
    if (s.phase === 'pin') input.y = -1;
    advanceMatch(s, dt, input);
    advanceMatch(replay, dt, { ...input, lookX: 0.02, lookY: -0.03 });
  }
  assert.deepEqual(replay, s);
  assert.equal(s.phase, 'award');
  assert.equal(s.finish, 'Leg lock');
  assert.equal(p.throws, 1);
  assert.equal(s.record.pins, 1);
  assert.equal(s.leader, 0);
});

test('Sprawling can break a clinch, and releasing a pin preserves only the takedown', () => {
  const s = opening();
  s.bout = 3;
  s.players[1].stamina = 39;
  startHold(s, s.players[1], quiet);
  const input = idleInput();
  input.held.add('guard');
  input.y = -1;
  input.x = -s.hold.turn;
  steps(s, 264, input);
  assert.equal(s.phase, 'fight');
  assert.equal(s.record.escapes, 1);
  const settings = { tutorials: true, immersive: false };
  assert.match(matHud(s, settings).prompt!, /Counter/);
  steps(s, Math.ceil(s.players[0].counter / dt) + 1, input);
  assert.equal(s.players[0].counter, 0);
  assert.doesNotMatch(matHud(s, settings).prompt!, /Counter/);
  const pin = opening();
  pin.bout = 3;
  startHold(pin, pin.players[0], quiet);
  pin.phase = 'pin';
  steps(pin, 120);
  assert.equal(pin.finish, 'Takedown');
  assert.equal(pin.players[0].falls, 1);
  assert.equal(pin.record.pins, 0);
});

test('A judges’ decision uses falls first, then clean contact, with no fixed story outcome', () => {
  const s = opening();
  s.bout = 3;
  s.clock = bouts[s.bout].time - 0.005;
  s.players[0].falls = 2;
  s.players[1].touches = 17;
  steps(s, 1);
  assert.equal(s.phase, 'award');
  assert.equal(s.finish, 'Decision');
  assert.equal(s.leader, 0);
  assert.equal(face(s.players[0], s.players[1]), 0);
  const invalid = startMatch({ ...options, restored: { phase: 'award', revision: 1, bout: 3 } });
  assert.deepEqual(invalid, match(options));
});

test('A full keyboard replay can win each challenge and finish with Liam’s leg lock', async () => {
  const { matControls } = await import('../scripts/mats-player.mjs');
  const s = match({ ...options, seed: 8 }, false);
  const phases = new Set();
  for (let i = 0; i < 5000 && s.phase !== 'done'; i++) {
    phases.add(s.phase);
    const keys = matControls(s);
    const input = { ...idleInput(), ...keys, held: new Set(keys.held), pressed: new Set(keys.pressed) };
    steps(s, 20, input);
    for (const f of s.players) {
      assert.ok(Number.isFinite(f.yaw));
      assert.ok(f.stamina >= 0 && f.stamina <= 100);
      assert.ok(f.balance >= 0 && f.balance <= 100);
      assert.ok(radius(f) <= edge + 0.13);
    }
  }
  assert.equal(s.phase, 'done');
  assert.deepEqual(s.results.map(r => r.winner), [0, 0, 0, 0]);
  assert.equal(s.results[3].finish, 'Leg lock');
  assert.equal(matResult(s).rank, 3);
  assert.ok(s.record.counters > 0 && s.record.throws > 0 && s.record.pins > 0);
  for (const phase of ['entry', 'fight', 'tie', 'throw', 'pin', 'rise', 'award']) assert.ok(phases.has(phase));
  const elapsed = s.results.reduce((t, r) => t + r.seconds, 0);
  assert.ok(Math.abs(elapsed - s.active) < 1e-6);
});

test('The clinch explains which way to drive and announces the last challenge after the score', () => {
  const s = opening();
  s.bout = 3;
  const settings = { tutorials: true, immersive: false };
  startHold(s, s.players[0], quiet);
  s.hold.turn = 1;
  assert.match(matHud(s, settings).prompt!, /forward right/);
  s.hold.attacker = 1;
  assert.match(matHud(s, settings).prompt!, /back left/);
  s.phase = 'pin';
  assert.match(matHud(s, settings).prompt!, /guard/);
  const hint = matHud(s, settings);
  assert.equal(hint.meters?.[2].value, 1 - s.hold.leverage);
  s.phase = 'award';
  s.finish = 'Leg lock';
  s.leader = 0;
  assert.equal(matHud(s, settings).stat, '3rd / 24');
  assert.equal(matHud(s, settings).speech, undefined);
  s.age = 1.4;
  assert.equal(matHud(s, settings).speaker, 'Commandant Panchek');
});

test('Counter instructions follow the earned window, stamina and the next committed move', () => {
  const settings = { tutorials: true, immersive: false };
  const prompt = (s: Match) => matHud(s, settings).prompt;
  const guard = idleInput();
  guard.held.add('guard');
  for (const parry of [false, true]) {
    const s = opening();
    s.clock = 32;
    const [p, a] = s.players;
    Object.assign(p, { guard: 1, guarding: parry ? 0.09 : 0.4 });
    Object.assign(a, { stunned: 0, move: 'strike', age: 0.335, wind: 0.34, duration: 0.739, aim: Math.PI });
    steps(s, 1, guard);
    assert.ok(a.blocked);
    assert.equal(p.counter, parry ? 0.72 : 0.35);
    assert.match(prompt(s)!, /Counter.*{strike}.*{heavy}/);
    const spent = structuredClone(s);
    const jab = idleInput();
    jab.pressed.add('strike');
    steps(spent, 1, jab);
    assert.ok(spent.players[0].riposte);
    assert.doesNotMatch(prompt(spent)!, /Counter|Strike back/);
    spent.duration = 0;
    assert.doesNotMatch(prompt(spent)!, /Counter/);

    p.stamina = 15;
    assert.match(prompt(s)!, /Counter.*{strike}/);
    assert.doesNotMatch(prompt(s)!, /{heavy}/);
    p.stamina = 9;
    assert.doesNotMatch(prompt(s)!, /Counter/);
    p.stamina = 95;
    steps(s, Math.ceil(p.counter / dt) + 1, guard);
    assert.equal(p.counter, 0);
    assert.doesNotMatch(prompt(s)!, /Counter|Strike back/);
  }
});
