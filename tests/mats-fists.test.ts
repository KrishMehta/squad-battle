import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { Box3, MeshBasicMaterial, SkinnedMesh, Vector3, type Bone } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { animate } from '../src/mats/animation';
import { fitFists } from '../src/mats/fists';
import { match } from '../src/mats/match';
import { Rig } from '../src/mats/rig';
import { spectatorMesh } from '../src/mats/terraces';
import { presets } from '../src/rider/pose';
import { createTailoring } from '../src/rider/proportions';

// Keep the actual compressed geometry and byte weights. Skip only the
// browser image decoder, which has no bearing on the contact points.
async function asset(name: string) {
  const file = await readFile('public/rider/' + name + '.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'TestMaterial', loadMaterial: async () => new MeshBasicMaterial() }));
  const loaded = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  return loaded.scene;
}

function rim(mesh: SkinnedMesh, points: Map<string, Vector3>, collect: boolean) {
  const { position } = mesh.geometry.attributes;
  const index = mesh.geometry.index!;
  const edges = new Set<string>();
  const keys = new Map<number, string>();
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i)) < 0.36 || Math.abs(position.getY(i) - 0.92) > 0.026) continue;
    const key = new Vector3().fromBufferAttribute(position, i).toArray().join(',');
    const posed = mesh.getVertexPosition(i, new Vector3());
    if (collect) points.set(key, posed);
    else if (points.has(key)) assert.ok(points.get(key)!.distanceTo(posed) < 0.00001);
    keys.set(i, key);
  }
  for (let i = 0; i < index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = keys.get(index.getX(i + k)), b = keys.get(index.getX(i + (k + 1) % 3));
      if (!a || !b) continue;
      if (!edges.delete(b + '/' + a)) edges.add(a + '/' + b);
    }
  }
  return edges;
}

for (const model of [6, 7, 8, 9, 10]) {
  const { body } = presets[model];
  const kit = 'Kit' + model;
  test(kit + ' folds both hands, keeps its wrist seam closed and preserves world position', async () => {
    const group = await asset('uniform-' + body);
    const mesh = group.getObjectByName('Uniform') as SkinnedMesh;
    const forearm = group.getObjectByName(kit) as SkinnedMesh;
    const tailoring = createTailoring(model);
    mesh.geometry = tailoring.fit(mesh);
    forearm.geometry = tailoring.fit(forearm);
    const { skeleton } = mesh;
    const shared = skeleton.boneInverses;
    const count = shared.length;
    const close = fitFists(mesh, forearm, body === 'f');
    assert.equal(shared.length, count);
    assert.equal(skeleton.boneInverses.length, skeleton.bones.length);
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const scale = (body === 'm' ? 1 : 0.906) * 0.001;
    const axis = new Vector3(0, 0, 1);
    for (const side of [-1, 1]) {
      const suffix = side > 0 ? 'R' : 'L';
      const wrist = group.getObjectByName('Palm' + suffix) as Bone;
      const inverse = skeleton.boneInverses[skeleton.bones.indexOf(wrist)];
      const tips = new Map<number, { id: number; extent: number }>();
      for (let i = 0; i < position.count; i++) {
        const bone = skinIndex.getY(i);
        if (bone < count || !skeleton.bones[bone].name.endsWith(suffix)) continue;
        const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
        assert.ok(Math.abs(sum - 1) < 1e-6, 'A rounding error would move vertices with the actor');
        const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(inverse).applyAxisAngle(axis, -side * 0.424);
        const digit = Math.floor((bone - count) / 3) % 5;
        const extent = digit === 4 ? p.length() : -p.y;
        if (extent > (tips.get(digit)?.extent ?? 0)) tips.set(digit, { id: i, extent });
      }
      assert.equal(tips.size, 5);
      close(side, 0.988);
      wrist.rotation.set(0.34, 0.78 * side, -0.48 * side);
      group.position.set(2.7, 0, -2.5);
      group.updateMatrixWorld(true);
      for (const [digit, { id }] of tips) {
        const v = wrist.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(id, new Vector3())));
        v.applyAxisAngle(axis, -side * 0.424).multiplyScalar(1 / scale);
        if (digit === 4) {
          assert.ok(v.x * side < -50 && Math.abs(v.z) < 18, 'Thumb wraps outside the middle finger');
        } else {
          assert.ok(-v.y > 40 && -v.y < 75 && v.x * side < -13, 'Fingertip returns to the palm');
        }
      }
    }
    const points = new Map<string, Vector3>();
    const hand = rim(mesh, points, true), sleeve = rim(forearm, points, false);
    const pairs = [...hand].filter(line => sleeve.has(line.split('/').reverse().join('/')));
    assert.equal(pairs.length, hand.size);
    assert.ok(pairs.length >= 38);
    tailoring.dispose();
  });
}

async function matRig(model: number, background = false) {
  const { body } = presets[model];
  const lod = background ? '-low' : '';
  const group = await asset('uniform-' + body + lod);
  const head = await asset('head-' + model + lod);
  const mesh = group.getObjectByName('Uniform') as SkinnedMesh;
  const kit = group.getObjectByName('Kit' + model) as SkinnedMesh;
  const tailoring = createTailoring(model);
  mesh.geometry = tailoring.fit(mesh);
  kit.geometry = tailoring.fit(kit);
  head.traverse(part => {
    if (!(part instanceof SkinnedMesh)) return;
    const face = part.clone();
    face.bind(mesh.skeleton, part.bindMatrix);
    group.add(face);
  });
  const unused: SkinnedMesh[] = [];
  group.traverse(part => {
    if (part instanceof SkinnedMesh && part.name.startsWith('Kit') && part !== kit) unused.push(part);
  });
  for (const part of unused) part.removeFromParent();
  return new Rig({
    group, stridePhase: 0, update() {}, async setLowCostume() {}, setGhost() {}, dispose: tailoring.dispose
  });
}

test('The back rows and the audience in Battle Brief keep the raised fist silhouettes', async () => {
  await MeshoptSimplifier.ready;
  for (const [model, style, sides] of [[7, 1, [-1]], [6, 2, [-1, 1]], [9, 4, [1]]] as const) {
    const rig = await matRig(model, true);
    for (const level of [-1, 0, 2]) {
      const mesh = spectatorMesh(rig, style, level);
      const { position, swing, curve } = mesh.attributes;
      const point = new Vector3(), delta = new Vector3();
      for (const side of sides) {
        const hand = new Box3();
        // At full cheer the shader adds both offsets to each rest point.
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).add(delta.fromBufferAttribute(swing, i)).add(delta.fromBufferAttribute(curve, i));
          if (side * point.x < 0 || point.y < 1.945) continue;
          hand.expandByPoint(point);
        }
        const original = rig.rider.group.getObjectByName('Uniform') as SkinnedMesh;
        const full = new Box3();
        for (let i = 0; i < original.geometry.attributes.position.count; i++) {
          original.getVertexPosition(i, point);
          if (side * point.x > 0 && point.y >= 1.945) full.expandByPoint(point);
        }
        assert.ok(!full.isEmpty() && !hand.isEmpty());
        // Keep each outer edge within 12 mm of the skinned source.
        for (const axis of ['x', 'y', 'z'] as const) {
          assert.ok(Math.abs(full.min[axis] - hand.min[axis]) < 0.012);
          assert.ok(Math.abs(full.max[axis] - hand.max[axis]) < 0.012);
        }
      }
      mesh.dispose();
    }
    rig.rider.dispose();
  }
});

async function guardRig(model: number) {
  const rig = await matRig(model);
  const { body } = presets[model];
  const group = rig.rider.group;
  const mesh = group.getObjectByName('Uniform') as SkinnedMesh;
  const kit = group.getObjectByName('Kit' + model) as SkinnedMesh;
  rig.closeFist = fitFists(mesh, model >= 6 ? kit : undefined, body === 'f');

  // Measure the surfaces of the posed hands, including the folded fingers.
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const hands = { L: [] as number[], R: [] as number[] };
  for (let i = 0; i < skinIndex.count; i++) {
    for (let j = 0; j < 4; j++) {
      if (!skinWeight.getComponent(i, j)) continue;
      const name = mesh.skeleton.bones[skinIndex.getComponent(i, j)].name;
      if (!/^(Grip|Palm)/.test(name)) continue;
      hands[name.endsWith('L') ? 'L' : 'R'].push(i);
      break;
    }
  }
  function bounds(side: 'L' | 'R') {
    group.updateMatrixWorld(true);
    const box = new Box3(), point = new Vector3();
    for (const i of hands[side]) box.expandByPoint(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld));
    assert.ok(!box.isEmpty());
    return box;
  }
  return { rig, bounds };
}

test('Close guards stay separate and an incoming punch stops at the raised glove', async () => {
  for (const [player, opponent] of [[1, 6], [10, 9]]) {
    const hero = await guardRig(player), rival = await guardRig(opponent);
    const s = match({ mode: 'story', difficulty: 'standard', seed: 8, rider: player });
    s.phase = 'fight';
    const [p, a] = s.players;
    Object.assign(p, { x: 0, z: 0.3785, aim: 0 });
    Object.assign(a, { x: 0, z: -0.3785, aim: Math.PI });
    for (const guard of [0, 1]) {
      p.guard = a.guard = guard;
      for (const yaw of [-0.23, 0.23, 0]) {
        p.yaw = yaw;
        a.yaw = Math.PI - yaw;
        animate(s, [hero.rig, rival.rig], 0);
        assert.ok(hero.bounds('L').min.z > rival.bounds('R').max.z);
        assert.ok(hero.bounds('R').min.z > rival.bounds('L').max.z);
      }
    }
    p.guard = 0;
    for (const move of ['strike', 'heavy']) {
      const jab = move === 'strike';
      a.guard = 1;
      Object.assign(p, { move, hand: jab ? -1 : 1, wind: 0.5, age: 0.5, duration: 1.2, contact: true, blocked: true });
      animate(s, [hero.rig, rival.rig], 0);
      const fist = hero.bounds(jab ? 'L' : 'R'), cover = rival.bounds(jab ? 'R' : 'L');
      const gap = fist.min.z - cover.max.z;
      assert.ok(gap > -0.003 && gap < 0.025, move + ' gap ' + gap);
      assert.ok(fist.max.x > cover.min.x && fist.min.x < cover.max.x);
      assert.ok(fist.max.y > cover.min.y && fist.min.y < cover.max.y);

      a.guard = 0;
      p.age += 0.12;
      animate(s, [hero.rig, rival.rig], 0);
      assert.ok(hero.bounds(jab ? 'L' : 'R').min.z > fist.min.z, 'The glove recoils after a block');

      // An earlier save can resume at impact without the block flag.
      p.age = p.wind;
      Reflect.deleteProperty(p, 'blocked');
      animate(s, [hero.rig, rival.rig], 0);
      assert.ok(hero.bounds(jab ? 'L' : 'R').min.z < fist.min.z, 'An unblocked punch reaches beyond the guard');
    }
    hero.rig.rider.dispose();
    rival.rig.rider.dispose();
  }
});
