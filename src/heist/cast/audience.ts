import * as T from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

import { Rig } from '../../mats/rig';
import { atlas, materials, spectatorMesh } from '../../mats/terraces';
import { createRider } from '../../rider';
import { random } from '../../scene/kit';
import { angle, limit } from '../space';
import type { Operation } from '../state';
import type { Contacts, View } from './actor';

const models = [1, 7, 6, 3, 2, 5];

export async function assembly(root: T.Group, quality: number, renderer: T.WebGLRenderer) {
  const loaded = await Promise.allSettled(models.map(i => createRider(i, true)));
  const crowd: Rig[] = [];
  for (const r of loaded) if (r.status === 'fulfilled') crowd.push(new Rig(r.value));
  const missing = loaded.find(r => r.status === 'rejected');
  if (missing) {
    for (const r of crowd) r.rider.dispose();
    throw missing.reason;
  }
  await MeshoptSimplifier.ready;
  const map = atlas(crowd, quality);
  // The audience first appears on the cut to the hearing.
  renderer.initTexture(map);
  const { cloth, shadow, impulse } = materials(map);
  const audience = new T.Group();
  audience.name = 'Battle Brief audience';
  root.add(audience);
  audience.visible = false;
  const rng = random(27451);
  const places = models.map(() => [] as { x: number; y: number; z: number; yaw: number }[]);
  // The front row belongs to the returning squad. Leave a clear path down
  // the central carpet and space beside the pillars at the back of the room.
  for (const z of [81, 85, 89, 93]) {
    for (const x of [26, 43]) {
      for (let i = -5; i <= 5; i++) {
        if (z === 81 && Math.abs(i) <= 2) continue;
        const px = x + i * 0.812 + (rng() - 0.5) * 0.159;
        const pz = z + 1.03 + (rng() - 0.5) * 0.23;
        if (z === 89 && (Math.abs(px - 28) < 0.93 || Math.abs(px - 48) < 0.93 || Math.abs(px - 38) < 0.95)) continue;
        const yaw = Math.atan2(34 - px, pz - 75.54) + (rng() - 0.5) * 0.19;
        const row = (Math.floor(rng() * 4) + i + z) % models.length;
        places[row].push({ x: px, y: 0, z: pz, yaw });
      }
    }
  }
  const temp = new T.Object3D();
  const meshes = crowd.map((rig, row) => {
    const seats = places[row];
    const geo = spectatorMesh(rig, row, quality === 0 ? -1 : 0);
    const mesh = new T.InstancedMesh(geo, cloth, seats.length);
    const seed = new Float32Array(4 * seats.length);
    for (const [i, p] of seats.entries()) {
      seed.set([rng() * 12, rng(), rng(), row % 3 === 0 ? 1 : 0], i * 4);
      const width = 0.9 + 0.17 * rng();
      temp.scale.set(width, 0.913 + 0.185 * rng(), width);
      temp.position.set(p.x, p.y, p.z);
      temp.rotation.y = angle(-p.yaw);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
    }
    geo.setAttribute('seat', new T.InstancedBufferAttribute(seed, 4));
    mesh.receiveShadow = true;
    audience.add(mesh);
    return mesh;
  });
  for (const rig of crowd) rig.rider.dispose();
  let energy = 0.17;
  return {
    update(view: View, contacts: Contacts, s: Operation, dt: number) {
      audience.visible = s.stage === 'present';
      if (!audience.visible) return;
      const positive = s.mood === 1;
      const noise = positive ? 0.71 + 0.13 * Math.cos(view.now * 5.4) :
        s.mood === 2 ? 0.14 : 0.238 + 0.063 * Math.sin(view.now * 1.56);
      energy += (noise - energy) * limit(dt * 4.21);
      impulse.set(view.now, energy);
      for (const group of places) for (const p of group) contacts.add(p, 0.904);
    },
    dispose() {
      audience.removeFromParent();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      map.dispose();
      shadow.dispose();
      cloth.dispose();
      audience.clear();
    }
  };
}
