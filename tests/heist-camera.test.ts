import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput, type Preferences } from '../src/contracts';
import { Eyes } from '../src/heist/camera';
import { entrant, head, pointAlong, visibleToPlayer, walk } from '../src/heist/motion';
import { spot } from '../src/heist/plan';
import { distance, shutDoors, trace } from '../src/heist/space';

const prefs = { fov: 69, bob: 0.45, shake: 0.5, distance: 1.35, shoulder: 1 } as Preferences;
const leaves = shutDoors();

test('The camera changes neither momentum, contact nor interaction reach', () => {
  const eyes = new Eyes();
  const p = entrant(0, -10.2);
  const input = idleInput();
  input.y = 1;
  for (let i = 0; i < 900; i++) {
    input.held = new Set(i < 306 ? ['run'] : ['left']);
    input.pressed = new Set(i === 344 ? ['crouch'] : []);
    walk(p, leaves, input, 1 / 120, 0, false, () => {});
    if (i % 7) continue;
    const snapshot = { ...p };
    const reach = visibleToPlayer(p, pointAlong(p, 1), leaves, 1.5);
    eyes.place(p, { ...prefs, first: !!(i % 2) }, 1 / 30, leaves, []);
    assert.deepEqual(p, snapshot);
    assert.equal(visibleToPlayer(p, pointAlong(p, 1), leaves, 1.5), reach);
  }
  assert.ok(p.low > 0.95 && p.y > 2 && p.lean < -0.3);
});

test('A closed door stops the camera boom and interactions', () => {
  const eyes = new Eyes();
  const p = entrant(0, -107.8);
  p.pitch = 0;
  eyes.place(p, { ...prefs, first: false }, 1 / 60, leaves, []);
  assert.ok(eyes.camera.position.z < -106.1);
  assert.equal(trace(head(p), eyes.camera.position, leaves), 1);
  p.yaw = Math.PI;
  assert.equal(visibleToPlayer(p, spot(0, -105.4, 1.1), leaves, 3), false);
  eyes.place(p, { ...prefs, first: true }, 1 / 60, leaves, []);
  assert.ok(distance(head(p), eyes.camera.position) < 0.14);
});

test('Leaning cannot move the eye through a jamb', () => {
  const eyes = new Eyes(), p = entrant(8.4, -114);
  const i = idleInput();
  i.held.add('right');
  for (let t = 0; t < 240; t++) walk(p, leaves, i, 1 / 120, 0, false, () => {});
  assert.ok(p.lean > 0.4 && p.lean < 0.52);
  eyes.place(p, { ...prefs, first: true }, 0, leaves, []);
  assert.ok(eyes.camera.position.x < 8.73);
});

test('Inspecting, zooming and putting a dispatch away ease into the walking view', () => {
  for (const hz of [30, 60, 90]) for (const shoulder of [-1, 1]) for (const distance of [0.7, 1.5]) {
    const eyes = new Eyes(), p = entrant(0, -114);
    const settings = { ...prefs, first: false, shoulder, distance };
    p.pitch = -0.152;
    const { camera } = eyes;
    const origin = head(p);
    eyes.place(p, settings, 0, leaves, []);
    const walking = camera.position.clone();
    let range = walking.distanceTo(origin);
    for (const inspection of [0, 1, undefined]) {
      for (let i = 0; i < hz; i++) {
        const before = camera.position.clone(), rotation = camera.quaternion.clone();
        eyes.place(p, settings, 1 / hz, leaves, [], undefined, { close: inspection !== undefined, inspection });
        // Bound the angular and linear step throughout the move, including release.
        assert.ok(camera.position.distanceTo(before) < 16 / hz);
        assert.ok(camera.quaternion.angleTo(rotation) < 3.8 / hz);
        assert.equal(trace(origin, camera.position, leaves), 1);
      }
      assert.equal(Math.sign(camera.position.x), shoulder);
      if (inspection !== undefined) {
        assert.ok(camera.position.distanceTo(origin) < range - 0.25);
        range = camera.position.distanceTo(origin);
      }
    }
    assert.ok(camera.position.distanceTo(walking) < 0.02);
  }
});

test('Reading beside the map frame leaves space in front of the eye without moving the player', () => {
  const eyes = new Eyes(), p = entrant(8.17, -116.8);
  p.pitch = -0.152;
  p.yaw = Math.PI / 2;
  p.crouching = true;
  p.low = 1;
  const before = { ...p };
  const { camera } = eyes;
  for (const first of [true, false, true]) {
    const settings = { ...prefs, first };
    const { drawBack } = eyes.place(p, settings, 1 / 60, leaves, [], undefined, { close: true, inspection: 1 });
    assert.ok(drawBack > 0.27 && drawBack < 0.35);
    assert.equal(trace(head(p), camera.position, leaves), 1);
    if (first) assert.ok(8.525 - camera.position.x > 0.29);
    assert.equal(camera.near < 0.05, first);
    assert.deepEqual(p, before);
  }
  eyes.place(p, { ...prefs, first: true, reduced: true }, 0, leaves, []);
  assert.ok(camera.position.x > 8.4);
});

test('The open plan clears a shelf to the left and releases the lean on exit', () => {
  const eyes = new Eyes(), p = entrant(-7.2, -124);
  p.pitch = -0.152;
  p.lean = -0.55;
  const before = { ...p };
  const settings = { ...prefs, first: true };
  const frame = eyes.place(p, settings, 0, leaves, [], undefined, { close: true, atlas: true });
  assert.ok(eyes.camera.position.x - (-7.59) > 0.49);
  assert.ok(frame.stance.lean > 0);
  assert.equal(trace(head(p), eyes.camera.position, leaves), 1);
  for (let i = 0; i < 30; i++) eyes.place(p, settings, 1 / 60, leaves, []);
  assert.ok(Math.abs(eyes.camera.position.x - head(p).x) < 0.001);
  assert.deepEqual(p, before);
});

test('Another cadet can block the inspection camera without blocking the player', () => {
  const eyes = new Eyes(), p = entrant(0, -114);
  const settings = { ...prefs, first: false };
  p.pitch = -0.152;
  const before = { ...p };
  const view = { close: true, inspection: 0 };
  eyes.place(p, settings, 0, leaves, [], undefined, view);
  const vacant = eyes.camera.position.clone();
  const neighbour = spot(0.45, -113.55);
  eyes.place(p, settings, 1 / 60, leaves, [neighbour], undefined, view);
  assert.ok(eyes.camera.near < 0.05);
  assert.ok(eyes.camera.position.distanceTo(head(p)) < 0.01);
  for (let i = 0; i < 60; i++) eyes.place(p, settings, 1 / 60, leaves, [], undefined, view);
  assert.ok(eyes.camera.position.distanceTo(vacant) < 0.01);
  assert.deepEqual(p, before);
});
