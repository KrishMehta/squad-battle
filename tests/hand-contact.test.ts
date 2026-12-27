import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';

import { cradle, pickup, reach, ringPoint } from '../src/heist/hand-contact';
import { entrant } from '../src/heist/motion';
import { byDoor, doors } from '../src/heist/plan';
import { latch, relative, shutDoors, swing, trace } from '../src/heist/space';
import type { RiderPose } from '../src/rider';

test('Desk evidence stays flat until contact and clears the desk before turning', () => {
  let last = pickup(0, 1.35, false)!;
  assert.equal(last.grasp, 0);
  for (let frame = 1; frame < 66; frame++) {
    const current = pickup(frame / 120, 1.35, false)!;
    for (const key of ['grasp', 'support', 'lift', 'twist'] as const) {
      assert.ok(current[key] >= last[key] && current[key] <= 1);
    }
    if (current.lift > 0) assert.equal(current.grasp, 1);
    if (current.twist > 0) assert.ok(current.lift > 0.1);
    if (current.grasp < 0.99) assert.equal(current.support, 0);
    last = current;
  }
  assert.ok(last.lift > 0.99 && last.advance < 0.01);
  assert.equal(last.twist, 1);
  assert.equal(last.support, 1);
  assert.ok(pickup(0.18, 0.8, false)!.advance < pickup(0.18, 1.35, false)!.advance);
});

test('Notes, distant retrieval, reduced motion and settled inspections skip the reach', () => {
  assert.equal(pickup(undefined, 1.35, false), undefined);
  assert.equal(pickup(0.18, 1.85, false), undefined);
  assert.equal(pickup(0.18, 1.35, true), undefined);
  assert.equal(pickup(0.6, 1.35, false), undefined);
});

test('A hand hooks the visible brass ring on either face of the swinging leaf', () => {
  for (const door of doors) for (const open of [-0.91, -0.12, 0, 0.33, 0.99]) {
    const mark = latch(door, open);
    const a = swing(door, open), c = Math.cos(a), s = Math.sin(a);
    for (const sign of [-1, 1]) {
      const viewer = { x: mark.x + sign * s, y: mark.y + 0.5, z: mark.z + sign * c };
      const delta = new Vector3().copy(ringPoint(mark, viewer, a)).sub(mark);
      const radius = Math.hypot(c * delta.x - s * delta.z, delta.y + 0.08);
      assert.ok(Math.abs(radius - 0.104) < 0.002);
      const depth = sign * (s * delta.x + c * delta.z);
      assert.ok(depth > 0.18 && depth < 0.224);
    }
  }
});

test('Distant interactions extend a relaxed hand within arm length and leave the socket unchanged', () => {
  const leaves = shutDoors(), mark = latch(byDoor.armoury, 0);
  const p = entrant(mark.x - 0.79, mark.z + 1.61);
  p.yaw = 0.3;
  const chest = relative(p, p.yaw, 0.09, 0, 1.43);
  const hold = { reach: mark, door: 'armoury' };
  const saved = structuredClone({ hold, leaves, p });
  const pose: RiderPose = {};
  reach(pose, p, chest, hold, leaves, 1);
  const length = new Vector3().copy(pose.rightHand!).distanceTo(relative(chest, p.yaw, 0, 0.165));
  assert.ok(length >= 0.65 && length < 0.71);
  assert.ok(pose.rightGrip!.curl < 0.2);
  assert.deepEqual({ hold, leaves, p }, saved);
});

test('The chart turns away from a closed door and can be supported with one hand', () => {
  const leaves = shutDoors(), door = byDoor.armoury;
  const p = entrant(door.x, door.z + 0.59);
  p.yaw = Math.PI / 2;
  const roll = new Group();
  roll.position.set(p.x, p.y + 1.39, p.z);
  const pose: RiderPose = {};
  cradle(roll, pose, p, leaves, 1, 0, 0);
  assert.ok(Math.abs(roll.rotation.z) > 0.35);
  for (const x of [-0.64, 0.64]) {
    const end = new Vector3(x, 0, 0).applyQuaternion(roll.quaternion).add(roll.position);
    assert.equal(trace(roll.position, end, leaves, 0.064), 1);
  }
  cradle(roll, pose, p, leaves, 1, 1, 0);
  assert.equal(pose.rightGrip!.weight, 0);
  assert.equal(pose.leftGrip!.weight, 1);
});
