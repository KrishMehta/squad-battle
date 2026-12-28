import assert from 'node:assert/strict';
import test from 'node:test';

import { Group, Vector3 } from 'three';

import { stairSupport, tread } from '../src/heist/cast/steps';
import { floorY, rooms, turnX, turnZ } from '../src/heist/plan';

const place = (group: Group, x: number, z: number) => group.position.set(x, floorY(x, z), z);

function pose(group: Group, support: ReturnType<typeof stairSupport>, time: number, phase = 0, speed = 0) {
  const slope = Math.atan(Math.cos(group.rotation.y) / 3);
  const foot = { ankle: new Vector3(0.071, 0.086, 0), pitch: slope, yaw: 0, toe: 0, roll: 0, pole: new Vector3() };
  support(group, foot, {
    side: 1, slope, height: 0.086, roll: 0, air: 0, walk: speed ? 1 : 0,
    phase, duty: 0.45, speed, crouch: 0, time
  });
  const sole = group.localToWorld(foot.ankle.add(new Vector3(0, -0.086, -0.076)));
  return { sole, pitch: foot.pitch };
}

test('Straight stair supports include the nosings and end at the upper landing', () => {
  const step = (d: number) => Math.floor(tread(rooms.honour, 0, -74 - d).step);
  assert.equal(step(-0.04), -1);
  assert.equal(step(-0.03), 0);
  assert.equal(step(0.47), 1);
  assert.equal(step(17.975), 35);
  assert.equal(step(17.985), 36);
});

test('The inside edge of the west spiral exposes the next stone sooner', () => {
  const angle = Math.PI / 2 - 0.025;
  const at = (r: number) => Math.floor(tread(rooms.spiral, turnX - r * Math.sin(angle), turnZ + r * Math.cos(angle)).step);
  assert.equal(at(5.41), 21);
  assert.equal(at(9.18), 20);
});

test('A planted boot stays fixed while the body moves uphill or downhill', () => {
  for (const dir of [-1, 1]) {
    const group = new Group();
    group.rotation.y = dir > 0 ? 0 : Math.PI;
    const speed = 2.35;
    const support = stairSupport({ vx: 0, vz: -dir * speed });
    const stride = 0.61 + 0.094 * speed;
    let planted: Vector3 | undefined;
    for (let frame = 0; frame < 16; frame++) {
      const time = frame / 60;
      place(group, 0, -85.25 - dir * time * speed);
      const { sole, pitch } = pose(group, support, time, time * speed / (2 * stride), speed);
      planted ??= sole;
      assert.ok(sole.distanceTo(planted) < 1e-6);
      assert.equal(pitch, 0);
      const i = Math.floor(tread(rooms.honour, sole.x, sole.z).step);
      assert.ok(Math.abs(sole.y - 6 - (i + 0.5) / 6) < 1e-6);
    }
  }
});

test('A heel clears the upper stair before settling on the lower one', () => {
  for (const hz of [30, 60, 90]) {
    const group = new Group();
    group.rotation.y = Math.PI;
    const support = stairSupport();
    place(group, 0, -80.52);
    const top = pose(group, support, 0).sole.y;
    place(group, 0, -80.29);
    let passed = false;
    for (let i = 1; i <= hz / 2; i++) {
      const { sole } = pose(group, support, i / hz);
      const heel = tread(rooms.honour, sole.x, sole.z - 0.148).step;
      if (heel >= 13) assert.ok(sole.y >= top - 0.002, 'Heel caught the stair at ' + hz + ' Hz');
      else passed = true;
    }
    assert.ok(passed);
    assert.ok(Math.abs(pose(group, support, 0.6).sole.y - (top - 1 / 6)) < 0.001);
  }
});

test('A resumed pose drops old stair targets and leaves a level floor alone', () => {
  const group = new Group();
  group.scale.setScalar(1.04);
  const support = stairSupport();
  place(group, 0, -85.25);
  pose(group, support, 0);
  place(group, turnX - 6.7, turnZ);
  const resumed = pose(group, support, 1 / 60);
  const fresh = pose(group, stairSupport(), 0);
  assert.ok(resumed.sole.distanceTo(fresh.sole) < 1e-6);
  place(group, -0.5, -117);
  assert.equal(pose(group, support, 0.5).pitch, Math.atan(1 / 3));
});
