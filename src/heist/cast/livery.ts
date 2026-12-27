import * as T from 'three';

import { Batch, type Kit, type Swatch, type XYZ } from '../../scene/kit';
import type { Rider } from '../../rider';

const tau = 2 * Math.PI;
const brass = 0xe7bf81;
const smoke = 0x3c3941;
const red = 0x9c271f;
const navy = 0x18202d;
const sides = [-1, 1];

/** Build decorated, curved pieces in the local frame of one bone. Each
 * ring follows the changing cross-section of the wearer, including the
 * taper under a helm and the folds along a shoulder mantle. */
type Section = [height: number, width: number, depth: number, rear?: number];
type Tailor = (point: XYZ, theta: number, layer: number) => void;

export function shell(b: Batch, m: Swatch, color: number, rings: Section[], cut = Math.PI,
  fit?: Tailor, count = 36) {
  const geo = new T.BufferGeometry();
  const p: number[] = [], st: number[] = [], indices: number[] = [];
  for (const [i, [y, w, d, z = 0]] of rings.entries()) {
    for (let j = 0; j <= count; j++) {
      const a = (j * 2 / count - 1) * cut;
      const point: XYZ = [Math.sin(a) * w, y, z + Math.cos(a) * d];
      fit?.(point, a, i);
      p.push(...point);
      st.push(j / count, i / (rings.length - 1));
      const q = i * (count + 1) + j;
      if (!i || !j) continue;
      const a0 = q - count - 2, a1 = q - count - 1;
      indices.push(a0, a1, q, a0, q, q - 1);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(st, 2));
  geo.computeVertexNormals();
  b.put(geo, m, undefined, undefined, undefined, color);
  geo.dispose();
}

function medallion(b: Batch, at: XYZ, r: number, color: number) {
  const [x, y, z] = at;
  b.rod('brass', [x, y, z - 0.009], [x, y, z + 0.006], r, 12, brass);
  b.rod('paint', [x, y, z - 0.012], [x, y, z - 0.009], r * 0.83, 12, color);
  b.hoop('brass', [x, y, z - 0.013], r * 0.71, 0.0016, [0, 0, 0], 14, 5, brass);
  for (const sign of sides) {
    const p: XYZ = [x + sign * 0.57 * r, y + 0.34 * r, z - 0.015];
    b.rod('brass', [x, y - 0.45 * r, z - 0.015], p, r * 0.097, 5, brass);
    b.rod('brass', [x, y, z - 0.015], p, r * 0.071, 5, brass);
  }
}

function helm(b: Batch, captain: boolean) {
  // The raised visor leaves an open band at eye level. The quilted hood
  // descends behind the ears and tucks under the collar at the nape.
  shell(b, 'paint', 0x242331, [
    [-0.164, 0.099, 0.102, 0.048], [-0.14, 0.132, 0.137, 0.041],
    [-0.073, 0.139, 0.145, 0.037], [0.01, 0.117, 0.135, 0.018],
    [0.069, 0.107, 0.128, 0.019], [0.103, 0.089, 0.109, 0.018]
  ], 2.513, (p, a, i) => {
    p[2] += 0.004 * Math.sin(16 * a + i * 0.7);
    p[1] -= (1 - Math.abs(a) * 0.26) * 0.012 * Math.cos(a * 9);
  });
  shell(b, 'iron', 0xe1e7ef, [
    [0.033, 0.121, 0.147, 0.014], [0.041, 0.128, 0.15, 0.013], [0.065, 0.124, 0.148, 0.014],
    [0.104, 0.111, 0.133, 0.018], [0.134, 0.087, 0.107, 0.017],
    [0.157, 0.045, 0.064, 0.019], [0.165, 0.004, 0.004, 0.022]
  ], Math.PI, (p, a, i) => {
    p[1] -= 0.04 * Math.max(0, Math.cos(a)) * (1 - i / 7);
    p[2] -= 0.018 * Math.max(0, -Math.cos(a)) ** 3 * Math.max(0, 1 - i / 3);
  });
  shell(b, 'brass', captain ? 0xffba6a : 0xd3b184, [
    [0.035, 0.129, 0.17, 0.014], [0.046, 0.131, 0.17, 0.014],
    [0.053, 0.127, 0.159, 0.014]
  ], Math.PI, (p, a) => { p[1] -= 0.039 * Math.max(0, Math.cos(a)); });
  // Riveted cheek guards, sloping away from the jaw.
  for (const sign of sides) {
    b.rod('iron', [sign * 0.112, 0.053, -0.021], [sign * 0.073, -0.112, -0.059], 0.019, 8, 0xbad0de, 0.65);
    b.rod('brass', [sign * 0.129, 0.037, -0.022], [sign * 0.105, 0.037, -0.022], 0.014, 8, brass);
    b.rod('brass', [sign * 0.082, -0.101, -0.06], [sign * 0.067, -0.101, -0.06], 0.008, 6, brass);
  }
  // Join the raised nasal to the brim. The short wings pick up the
  // brass on the shoulder clasp even when the wearer is in shade.
  b.rod('iron', [0, 0.064, -0.149], [0, -0.024, -0.151], 0.0084, 8, 0xc2cad4, 0.61);
  for (const side of sides) {
    for (let i = 0; i < 3; i++) {
      const x = side * (0.036 - 0.007 * i);
      b.rod('brass', [0, 0.047 - i * 0.003, -0.157], [x, 0.069 - 0.009 * i, -0.143],
        0.0028, 6, brass, 0.47);
    }
    for (const a of [0.27, 0.52, 0.77, 1.02, 1.27]) {
      const x = side * Math.sin(a) * 0.132;
      const z = 0.014 - Math.cos(a) * 0.171;
      b.rod('brass', [x * 0.98, 0.044, z + 0.003], [x * 1.011, 0.044, z - 0.001], 0.0037, 7, 0xffdda0, 0.71);
    }
  }
  const length = 17;
  const ridge = (i: number, up: number): XYZ => {
    const a = -1.36 + i * 2.9 / length;
    return [0, 0.019 + (0.148 + up) * Math.cos(a), 0.017 + (0.154 + up) * Math.sin(a)];
  };
  for (let i = 0; i < length; i++) {
    b.rod('brass', ridge(i, 0), ridge(i + 1, 0), 0.009, 6, brass);
    if (captain) {
      const tip = ridge(i + 0.52, 0.038 + 0.057 * Math.sin(2.357 * i / length));
      b.rod('paint', ridge(i, 0), tip, 0.016, 7, i % 2 ? 0xdc3c2c : red, 0.68);
    }
  }
}

// The cadet rigs place the eyes at different heights above the head
// pivot. Fit the metal band to the sculpted brow in bind space once.
function fitHelm(root: T.Group, helm: T.Group) {
  const bounds = (name: string) => {
    const mesh = root.getObjectByName(name) as T.SkinnedMesh;
    const joint = mesh.skeleton.bones.findIndex(b => b.name === 'Head');
    const transform = mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
    const positions = mesh.geometry.getAttribute('position') as T.BufferAttribute;
    return new T.Box3().setFromBufferAttribute(positions).applyMatrix4(transform);
  };
  const brow = bounds('Brow'), face = bounds('Face');
  const bottom = brow.max.y + 0.011;
  const width = Math.max(face.max.x, -face.min.x) + 0.022;
  const front = Math.max(-brow.min.z + 0.035, -face.min.z + 0.016);
  const rear = face.max.z + 0.026;
  const depth = (front + rear) / 0.34;
  helm.scale.set(width / 0.129, (face.max.y + 0.035 - bottom) / 0.132, depth);
  helm.position.set(0, bottom - 0.033 * helm.scale.y, 0.156 * depth - front);
}

function scarf(b: Batch, color: number, formal = false) {
  const top = formal ? 0.277 : 0.247;
  const fit: Tailor = (p, a, i) => {
    p[1] += 0.009 * Math.sin(a * 3 + i * 0.72) + 0.037 * Math.cos(a);
    p[2] += 0.004 * Math.cos(7 * a + i * 0.27);
    if (!formal) {
      p[2] -= Math.max(0, Math.cos(a)) * 0.042;
      p[1] -= Math.max(0, Math.cos(a)) * 0.031;
    }
  };
  shell(b, 'paint', color, [
    [0.168, 0.156, 0.154, 0.007], [0.189, 0.15, 0.157, 0.006],
    [0.196, 0.155, 0.152, 0.005], [0.212, 0.14, 0.148, 0],
    [0.22, 0.136, 0.154, 0.008], [top, 0.112, 0.118, 0.009],
    [top + 0.008, 0.099, 0.112, 0.009]
  ], Math.PI, fit);
  if (formal) {
    shell(b, 'brass', brass, [[0.17, 0.157, 0.158, 0.007], [0.177, 0.156, 0.161, 0.007]], Math.PI, fit);
  }
}

function mantle(b: Batch, color: number, formal: boolean) {
  const width = formal ? 0.257 : 0.247;
  const fold: Tailor = (p, a, i) => {
    p[1] += Math.min(1, i * 0.27) * 0.067 * Math.sin(a) ** 2;
    p[1] -= Math.max(0, 1 - i * 0.38) * (0.045 * Math.cos(a * 2) + 0.01 * Math.sin(7 * a));
    p[2] += Math.max(0, 1 - i * 0.21) * 0.021 * Math.sin(18 * a);
  };
  shell(b, 'paint', color, [
    [-0.436, 0.227, 0.246, 0.052], [-0.301, 0.216, 0.227, 0.038],
    [-0.072, 0.209, 0.198, 0.027], [0.134, width, 0.172, 0.022],
    [0.174, width + 0.011, 0.153, 0.019], [0.192, 0.167, 0.116, 0.013],
    [0.211, 0.126, 0.099, 0]
  ], 1.68, fold, 40);
  scarf(b, color, true);
  // A broad cross-belt and the embossed badge stay clear of moving arms.
  const point = (u: number): XYZ => {
    const x = 0.139 - 0.281 * u;
    return [x, 0.211 - 0.398 * u, -0.155 - 0.008 * Math.sin(u * Math.PI) + 2.01 * x * x];
  };
  for (let i = 0; i < 9; i++) {
    const aa = point(i / 9), bb = point((i + 1) / 9);
    b.beam('paint', aa, bb, formal ? 0.073 : 0.052, 0.019, 0.004, formal ? color : 0x48342d);
    for (const s of sides) {
      const dx = (formal ? 0.028 : 0.021) * s;
      b.rod('brass', [aa[0] + dx, aa[1] - dx * 0.71, aa[2] - 0.011],
        [bb[0] + dx, bb[1] - dx * 0.71, bb[2] - 0.011], 0.0016, 5, brass);
    }
  }
  medallion(b, [0.097, 0.142, -0.152], 0.034, color === red ? red : navy);
  if (formal) {
    for (let i = 0; i < 3; i++) {
      const x = -0.092 + 0.026 * i;
      b.box('paint', [x, 0.123, -0.141], [0.023, 0.043, 0.011], 0, [0x39668a, red, 0xceb47c][i]);
      b.rod('brass', [x, 0.096, -0.153], [x, 0.096, -0.145], 0.011, 9, brass);
    }
  }
}

export type Dress = 'sentry' | 'captain' | 'officer' | 'herald' | 'veteran' | 'mess' |
  'teal' | 'indigo' | 'copper' | 'grey' | 'plain';

export class Wardrobe {
  private readonly clothes = new Map<string, T.Group>();

  private readonly uniform: Kit;

  constructor(kit: Kit) {
    // The wall plates use a heavy scale texture. A smoother finish gives
    // small badges and the rim of each helmet a readable edge in moonlight.
    const brass = kit.mat.brass.clone(), iron = kit.mat.iron.clone(), paint = kit.mat.paint.clone();
    brass.color.set(0xffeed6);
    brass.normalScale.setScalar(0.31);
    brass.metalness = 0.59;
    brass.emissive.set(0xf1ab60);
    brass.emissiveIntensity = 0.052;
    iron.color.set(0xb1c2d1);
    iron.normalScale.setScalar(0.47);
    iron.emissive.set(0x9bb3d4);
    iron.emissiveIntensity = 0.021;
    paint.color.set(0xf8f5ed);
    this.uniform = { ...kit, mat: { ...kit.mat, brass, iron, paint } };
  }

  piece(key: string, draw: (b: Batch) => void) {
    if (!this.clothes.has(key)) {
      const b = new Batch(), root = new T.Group();
      draw(b);
      b.bake(this.uniform, root);
      root.name = key;
      this.clothes.set(key, root);
    }
    return this.clothes.get(key)!.clone();
  }

  dress(rider: Rider, style: Dress) {
    const guard = style === 'sentry' || style === 'captain';
    const official = style === 'officer' || style === 'herald' || style === 'veteran';
    const colors = {
      captain: red, sentry: 0x28303e, mess: 0x3b404d, officer: 0x3d2127, herald: 0x172038, veteran: 0x2b333a,
      teal: 0x17535d, indigo: 0x433452, copper: 0x683927, grey: 0x4d545e, plain: smoke
    };
    if (style === 'plain') return;
    const root = rider.group;
    if (guard) {
      root.getObjectByName('Hair')!.visible = false;
      const hat = this.piece(style + ' helm', b => helm(b, style === 'captain'));
      fitHelm(root, hat);
      root.getObjectByName('Head')!.add(hat);
    }
    const torso = this.piece(style + ' livery', b => {
      if (guard || official || style === 'mess') mantle(b, colors[style], official);
      else scarf(b, colors[style]);
    });
    root.getObjectByName('Chest')!.add(torso);
  }

  dispose() {
    for (const root of this.clothes.values()) root.traverse(part => {
      if (part instanceof T.Mesh) part.geometry.dispose();
    });
    this.clothes.clear();
    const { brass, iron, paint } = this.uniform.mat;
    brass.dispose();
    iron.dispose();
    paint.dispose();
  }
}
