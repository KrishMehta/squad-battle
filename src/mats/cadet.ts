import * as T from 'three';

import { createRider, presets, type Rider } from '../rider';
import { dressHair } from '../rider/hair';
import { fitFists } from './fists';
import { matY } from './floor';
import { bouts, clamp, smooth } from './match';
import { Rig, v } from './rig';

const sides = [-1, 1];
const thread = [0x942d1c, 0xb69744, 0x9c3f23, 0x346486];
const cadets = [
  { width: 1.061, jaw: 0.079, arch: 0.082, dye: 0x572b18, length: 1.027 },
  { width: 0.922, jaw: -0.038, arch: -0.024, dye: 0xffbf75, length: 1.03 },
  { width: 1.019, jaw: 0.121, arch: 0.043, dye: 0x865834, length: 0.936 },
  { width: 0.906, jaw: -0.087, arch: -0.056, dye: 0x8f694f, length: 1.067 }
];

// The visiting cadets share the supplied rig. Give each one fitted facial
// proportions and a distinct crop, with no named rider insignia or weapons.
function visitor(rider: Rider, bout: number) {
  const d = cadets[bout];
  const resources: (T.BufferGeometry | T.Material)[] = [];
  const cast = (name: string) => rider.group.getObjectByName(name) as T.SkinnedMesh;
  for (const name of ['Face', 'Eyes', 'Lashes', 'Brow', 'Hair']) {
    const mesh = cast(name);
    const geometry = mesh.geometry.clone();
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const mask = smooth((y - 1.44) / 0.106);
      const jaw = clamp((1.61 - y) / 0.082);
      const breadth = 1 + mask * (d.width - 1 + jaw * d.jaw);
      const length = (y - 1.554) * (d.length - 1) * mask;
      const cheek = Math.exp(-((y - 1.582) ** 2) * 2300) * Math.min(1, Math.abs(x) / 0.026);
      const crop = name === 'Hair' ? smooth((y - 1.644) / 0.107) : 0;
      p.setXYZ(i, x * breadth + crop * (bout % 2 ? -0.003 : 0.002), y + length - 0.004 * crop,
        z * (1 + d.arch * mask) - 0.005 * cheek - crop * 0.001);
    }
    mesh.geometry = geometry;
    resources.push(geometry);
  }
  const hair = cast('Hair');
  const mat = (hair.material as T.MeshStandardMaterial).clone();
  dressHair(mat);
  mat.color.set(d.dye);
  hair.material = mat;
  resources.push(mat);
  rider.group.name = bouts[bout].wing + ' cadet';
  return resources;
}

// Leave swords and quivers with the seconds. Keep the same skinned
// collar, bracers and sleeves, including the rolled-up forearm panels.
function unarm(rider: Rider, model: number, guest: boolean) {
  if (!guest && model !== 2 && model !== 9) return [];
  const mesh = rider.group.getObjectByName('Kit' + model) as T.SkinnedMesh;
  const source = mesh.geometry;
  const geo = source.clone();
  const a = geo.attributes.position;
  const ix = geo.index!;
  const kept: number[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const one = ix.getX(i), two = ix.getX(i + 1), three = ix.getX(i + 2);
    const x = (a.getX(one) + a.getX(two) + a.getX(three)) / 3;
    const y = (a.getY(one) + a.getY(two) + a.getY(three)) / 3;
    const z = (a.getZ(one) + a.getZ(two) + a.getZ(three)) / 3;
    if (z > 0.09 && (model === 2 || model === 9)) continue;
    if (guest && z < -0.079 && y > 1.241 && y < 1.415 && Math.abs(x) > 0.034) continue;
    if (guest && y > 1.133 && y < 1.303 && Math.abs(x) > 0.289) continue;
    kept.push(one, two, three);
  }
  geo.setIndex(kept);
  mesh.geometry = geo;
  return [geo];
}

function wrap(rider: Rider, model: number, color: number) {
  const arm = rider.group.getObjectByName('UpperL')!, elbow = rider.group.getObjectByName('ForeL')!;
  const wide = [0.065, 0.071, 0.071, 0.072, 0.082, 0.075, 0.071, 0.075, 0.082, 0.088, 0.079][model];
  const band = new T.CylinderGeometry(wide - 0.004, wide + 0.002, 0.079, 26, 1, true);
  const silk = new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.77 });
  const trim = new T.MeshStandardMaterial({ color: 0xdfbe8a, side: T.DoubleSide, metalness: 0.36, roughness: 0.61 });
  const sash = new T.Mesh(band, silk);
  sash.position.copy(elbow.position).multiplyScalar(0.646);
  sash.position.x -= [-0.009, -0.003, -0.005, -0.003, 0.005, -0.001, -0.002, -0.002, 0.006, 0.009, 0.003][model];
  sash.position.y -= 0.009;
  sash.position.z -= 0.003;
  sash.quaternion.setFromUnitVectors(v(0, 1, 0), elbow.position.clone().normalize());
  arm.add(sash);
  const piping = sides.map(side => {
    const radius = wide + 0.0004 - 0.00235 * side;
    const hem = new T.Mesh(new T.CylinderGeometry(radius, radius, 0.004, 26, 1, true), trim);
    hem.position.y = side * 0.031;
    sash.add(hem);
    return hem.geometry;
  });
  return [band, ...piping, silk, trim];
}

function contacts(scene: T.Scene, rig: Rig) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const shade = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  shade.addColorStop(0, '#130e0efa');
  shade.addColorStop(0.42, '#160e0abb');
  shade.addColorStop(1, '#10090500');
  c.fillStyle = shade;
  c.fillRect(0, 0, 96, 96);
  const map = new T.CanvasTexture(canvas);
  const geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const patches = ['BootL', 'BootR', 'Pelvis'].map(key => {
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { key, mesh };
  });
  const out = v();
  return {
    update() {
      for (const { key, mesh } of patches) {
        const joint = rig.joints[key];
        const hip = key === 'Pelvis';
        const height = Math.max(0, joint.p.y - 0.092);
        out.set(0, 0, hip ? 0.071 : -0.071).applyQuaternion(joint.q).add(joint.p);
        rig.world(out);
        mesh.position.set(out.x, matY + 0.003, out.z);
        mesh.rotation.y = rig.rider.group.rotation.y;
        mesh.scale.set(hip ? 1.09 : 0.33, 1, hip ? 1.52 : 0.557);
        mesh.material.opacity = hip ? 0.6 - height * 0.49 : 0.68 * (1 - smooth(height / 0.34));
      }
    },
    hide() { for (const { mesh } of patches) mesh.visible = false; },
    show() { for (const { mesh } of patches) mesh.visible = true; },
    dispose() {
      for (const { mesh } of patches) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
      geo.dispose();
      map.dispose();
    }
  };
}

export async function fighter(scene: T.Scene, model: number, bout = -1) {
  const rider = await createRider(model);
  const rig = new Rig(rider);
  const resources = bout >= 0 ? visitor(rider, bout) : [];
  resources.push(...unarm(rider, model, bout >= 0), ...wrap(rider, model, bout >= 0 ? thread[bout] : 0x272128));
  const uniform = rider.group.getObjectByName('Uniform') as T.SkinnedMesh;
  const bare = model >= 6 ? rider.group.getObjectByName('Kit' + model) as T.SkinnedMesh : undefined;
  rig.closeFist = fitFists(uniform, bare, presets[model].body === 'f');
  const grounded = contacts(scene, rig);
  grounded.hide();
  return {
    rig,
    enter() {
      scene.add(rider.group);
      grounded.show();
    },
    shadow() {
      grounded.update();
      rider.group.getObjectByName('StowedGrip')!.visible = false;
    },
    exit() {
      rider.group.removeFromParent();
      grounded.hide();
    },
    dispose() {
      grounded.dispose();
      for (const item of resources) item.dispose();
      rider.dispose();
    }
  };
}

export type Cadet = Awaited<ReturnType<typeof fighter>>;
