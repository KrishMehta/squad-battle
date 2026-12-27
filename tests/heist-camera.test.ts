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
