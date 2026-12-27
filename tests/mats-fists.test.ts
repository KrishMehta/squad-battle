import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MeshBasicMaterial, Vector3, type Bone, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { fitFists } from '../src/mats/fists';
import { presets } from '../src/rider/pose';
import { createTailoring } from '../src/rider/proportions';

// Keep the actual compressed geometry and byte weights. Skip only the
// browser image decoder, which has no bearing on the contact points.
async function garment(body: string) {
  const file = await readFile('public/rider/uniform-' + body + '.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'TestMaterial', loadMaterial: async () => new MeshBasicMaterial() }));
  const asset = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  return asset.scene;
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
    const group = await garment(body);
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
