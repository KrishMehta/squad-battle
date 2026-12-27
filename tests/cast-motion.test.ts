import assert from 'node:assert/strict';
import test from 'node:test';

import { Track } from '../src/heist/cast/track';
import { mobile } from '../src/heist/movement';
import { angle } from '../src/heist/space';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b);

test('A patrol advances continuously across all renders of a 20 Hz tick', () => {
  const guard = mobile(0, -34, Math.PI - 0.1);
  const track = new Track();
  track.sample(guard, 10, 0, 0);
  guard.x += 0.24;
  const floor = guard.y;
  guard.y += 0.06;
  guard.gait = 0.89;
  guard.yaw = -Math.PI + 0.1;
  guard.speed = 4.8;
  const snapshot = structuredClone(guard);
  for (let i = 0; i < 6; i++) {
    const t = i / 120;
    const p = track.sample(guard, 10.05 + t, t, 1 / 120);
    near(p.x, 0.24 * i / 6);
    near(p.y, floor + 0.06 * i / 6);
    near(p.speed, 4.8 * i / 6);
    near(p.gait, 0.89 * i / 6);
    near(angle(p.yaw - Math.PI), 0.2 * i / 6 - 0.1);
  }
  near(track.sample(guard, 10.1, 0, 1 / 120).x, guard.x);
  assert.deepEqual(guard, snapshot);
});

test('Restoring, jumping and a long delay never blend through walls', () => {
  const track = new Track();
  const cadet = mobile(0, 97, 0);
  near(track.sample(cadet, 10, 0, 0, 0.24).z, 96.76);
  near(cadet.z, 97);
  cadet.z = -34.7;
  near(track.sample(cadet, 10.05, 0, 0.05).z, cadet.z);
  cadet.z += 0.51;
  near(track.sample(cadet, 10.27, 0.02, 0.22).z, cadet.z);
  const restored = structuredClone(cadet);
  restored.z += 0.3;
  near(track.sample(restored, 10.27, 0.02, 0).z, restored.z);
});
