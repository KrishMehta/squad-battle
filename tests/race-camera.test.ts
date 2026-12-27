import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Group, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Vector3, type SkinnedMesh } from 'three';

import { idleInput, type Preferences } from '../src/contracts';
import { sculpt } from '../src/drake/anatomy';
import { animate, soar } from '../src/drake/pose';
import { SkyCamera } from '../src/race/camera';
import { Race } from '../src/race/race';
import { motion } from '../src/race/recovery';
import { racingPose, type Riding } from '../src/race/riding';
import type { RaceTerrain } from '../src/race/terrain';
import type { Rider } from '../src/rider';
import { saddle } from '../src/saddle';

function harness(obstacle = Infinity) {
  const camera = new PerspectiveCamera(60, 16 / 9);
  const land = { top: (_x: number, z: number) => z > obstacle ? 160 : 0 } as RaceTerrain;
  const run = new Race(land, { rider: 0, mode: 'story', difficulty: 'standard', seed: 1 });
  const { s } = run;
  Object.assign(s.f, { x: 0, y: 48, z: 0, yaw: 0, pitch: 0, roll: 0.5, speed: 31 });
  const eye = new Vector3(0, 50, -0.4);
  const rider = { eye: (out: Vector3, _yaw: number, _pitch: number) => out.copy(eye) } as Riding;
  const prefs = {
    first: false, shoulder: 1, distance: 1, fov: 68, reduced: false, shake: 0, bob: 0, horizon: 1
  } as Preferences;
  const sky = new SkyCamera(camera, land);
  const input = idleInput();
  function frame(first: boolean) {
    prefs.first = first;
    sky.step(1 / 120, input, prefs);
    const dive = s.fall ? motion(s.fall, 200) : undefined;
    sky.frame(1 / 60, s, rider, s.f, dive, prefs);
  }
  return { camera, eye, s, frame, input, prefs };
}

test('Camera cuts during a bank and recovery preserve position, flight, targets and controls', () => {
  const { camera, s, frame, input, eye } = harness();
  s.fall = { side: 1, room: 1, time: 1.23 };
  const before = structuredClone(s);
  frame(false);
  assert.ok(camera.position.z > 28);
  const behind = camera.position.clone();
  frame(true);
  assert.ok(camera.position.distanceTo(eye) < 0.025);
  frame(false);
  assert.ok(camera.position.distanceTo(behind) < 1e-8);
  input.lookX = Math.PI * 0.5;
  frame(true);
  assert.ok(camera.getWorldDirection(new Vector3()).x > 0.8);
  input.lookX = 0;
  input.pressed.add('centre');
  frame(true);
  assert.ok(camera.getWorldDirection(new Vector3()).z < -0.8);
  assert.deepEqual(s, before);
});

test('The chase arm retracts before a ridge and honours shoulder and comfort settings', () => {
  const { camera, prefs, frame } = harness(15);
  frame(false);
  assert.ok(camera.position.z < 15 && camera.position.z > 10);
  const x = camera.position.x;
  prefs.shoulder = -1;
  frame(false);
  assert.ok(Math.abs(camera.position.x + x) < 1e-6);
  prefs.reduced = true;
  frame(true);
  assert.equal(camera.fov, 68);
  assert.ok(Math.abs(camera.rotation.z) < 1e-8);
  camera.aspect = 1.25;
  frame(true);
  assert.ok(camera.fov > 68);
});

test('The saddle sightline clears the crest throughout the wingbeat on the gorge descent', () => {
  const material = new MeshStandardMaterial();
  const beast = sculpt(true, { hide: material, horn: material, sail: material, fire: new MeshBasicMaterial() });
  beast.group.scale.setScalar(beast.spec.scale);
  const { seat } = saddle(beast, { group: new Group() } as Rider, 0, true);
  const crest = beast.group.getObjectByName('horn') as SkinnedMesh;
  const point = new Vector3();
  // At gate 42 the marker sits about 0.11 rad below the flight path.
  // Check the actual skinned silhouette from the tucked rider's eye height.
  for (let i = 0; i < 12; i++) {
    const motion = soar(321.83 + 0.13 * i, i * Math.PI / 6, 0.066);
    motion.watch *= 0.38;
    motion.power = i % 2 ? 0.15 : 0.95;
    animate(beast, motion);
    racingPose(beast, { pitch: -0.067, power: motion.power }, 0);
    beast.group.updateMatrixWorld(true);
    const eye = seat.localToWorld(new Vector3(0, 0.79, 0.285));
    let slope = -Infinity;
    for (let j = 0; j < crest.geometry.attributes.position.count; j++) {
      crest.getVertexPosition(j, point).applyMatrix4(crest.matrixWorld).sub(eye);
      if (Math.abs(point.x) < 0.18 * point.z) slope = Math.max(slope, point.y / point.z);
    }
    assert.ok(Number.isFinite(slope) && slope < -0.14, 'Crest crossed gate sightline at phase ' + i);
  }
});
