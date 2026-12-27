import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';

import { downstroke, impulse, nightAir, patrol, placement, rooms, windAt } from '../src/audio/acoustics';
import { shutDoors, obstruction } from '../src/heist/space';
import type { Room } from '../src/audio/types';

test('a footstep stays in the world through camera rotation and is muffled by a door', () => {
  const eye = new PerspectiveCamera();
  const guard = { x: 4, y: 0, z: -2 };
  const right = placement(eye.matrixWorld.elements, guard, 0, 3);
  assert.ok(right.pan > 0.8);
  const closed = placement(eye.matrixWorld.elements, guard, 1, 3);
  assert.ok(closed.cutoff < 600 && closed.gain < right.gain / 4);
  const ajar = placement(eye.matrixWorld.elements, guard, 0.5, 3);
  assert.ok(closed.cutoff < ajar.cutoff && ajar.cutoff < right.cutoff);
  eye.rotation.y = Math.PI;
  eye.updateMatrixWorld();
  const left = placement(eye.matrixWorld.elements, guard, 0, 3);
  assert.ok(left.pan < -0.8 && left.cutoff < right.cutoff);
  eye.position.copy(guard);
  eye.updateMatrixWorld();
  assert.equal(placement(eye.matrixWorld.elements, guard, 0, 3).gain, 1);
  assert.equal(placement(eye.matrixWorld.elements, { x: 40, y: 0, z: -2 }, 0, 3).gain, 0);
});

test('the desk hears the patrol through the door without reacting to a quiet companion', () => {
  const eye = new PerspectiveCamera();
  eye.position.set(0, 13.6, -118.5);
  eye.updateMatrixWorld();
  const m = eye.matrixWorld.elements;
  const boot = { x: 0, y: 12.1, z: -101.2 };
  const doors = shutDoors();
  const shut = obstruction(eye.position, boot, doors);
  doors.office.open = 1;
  const open = obstruction(eye.position, boot, doors);
  assert.ok(shut > open);
  const frame = { scene: 'heist', study: true } as const;
  const guard = patrol(m, boot, frame, 1.16, shut);
  assert.ok(guard.hush);
  const echo = placement(m, boot, shut, guard.range);
  assert.ok(echo.gain > 0.1 && echo.cutoff < placement(m, boot, open, guard.range).cutoff);
  assert.ok(!patrol(m, boot, frame, 0.51, shut).hush);
  assert.ok(!patrol(m, { ...boot, y: 6 }, frame, 1.16, shut).hush);
  assert.ok(!patrol(m, boot, { ...frame, speed: 1.1 }, 1.16, shut).hush);
});

test('the draft follows the north windows when the rider approaches or turns', () => {
  const eye = new PerspectiveCamera();
  eye.position.set(3, 13.7, -109);
  eye.updateMatrixWorld();
  const far = nightAir(eye.matrixWorld.elements, 'office', true);
  eye.position.z = -126;
  eye.updateMatrixWorld();
  const near = nightAir(eye.matrixWorld.elements, 'office', true);
  assert.ok(near.level > far.level && near.pan < 0);
  eye.rotation.y = Math.PI;
  eye.updateMatrixWorld();
  assert.ok(nightAir(eye.matrixWorld.elements, 'office', true).pan > 0);
});

test('the spiral stair returns sound earlier than the office and the hall holds the longest tail', () => {
  const early = (r: Room) => impulse(r, 32000, false).findIndex(x => x !== 0);
  assert.ok(early('stairs') < early('office'));
  assert.ok(rooms.hall.decay > rooms.corridor.decay);
  for (const room of Object.keys(rooms) as Room[]) {
    const left = impulse(room, 24000, false);
    const right = impulse(room, 24000, true);
    assert.notDeepEqual(left, right);
    const energy = left.reduce((sum, x) => sum + x * x, 0);
    assert.ok(energy > 0.5 && energy < 2);
    assert.ok(Math.abs(left.at(-1)!) < 0.001);
  }
});

test('each wing phase triggers once and a faster bank changes air speed, gain and direction', () => {
  for (const fps of [15, 30, 60, 120]) {
    let hits = 0;
    for (let i = 0; i < 4 * fps; i++) {
      if (downstroke((i % fps) * 2 * Math.PI / fps, ((i + 1) % fps) * 2 * Math.PI / fps)) hits++;
    }
    assert.equal(hits, 4);
  }
  assert.equal(downstroke(2.2, 2), false);
  const climb = windAt({ scene: 'race', speed: 15, bank: 1 });
  const dive = windAt({ scene: 'race', speed: 54, bank: -1 });
  assert.ok(climb.speed < dive.speed && climb.level < dive.level);
  assert.equal(climb.pan, -dive.pan);
});
