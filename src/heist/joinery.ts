import * as T from 'three';

import { random, type Batch, type XYZ } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, pale, smoke, stone, walnut } from './craft';
import type { Prop } from './plan';

export function candle(art: Atelier, root: T.Group, f: Frame, x: number, y: number, z: number, h: number) {
  f.rod('brass', [x, y, z], [x, y + 0.038, z], 0.107, gold, 10);
  f.rod('paint', [x, y + 0.035, z], [x, y + h, z], 0.044, 0xffe1ad, 10);
  f.rod('ember', [x, y + h + 0.01, z], [x + 0.012, y + h + 0.108, z], 0.026, 0xffdb95, 7, 0.02);
  art.halo(root, f.at(x, y + h + 0.063, z), 0.86);
}

function volume(f: Frame, x: number, y: number, z: number, w: number, h: number, color: number, d = 0.25) {
  f.box('timber', x, y + h / 2, z, w, h, d, color);
  f.box('paint', x, y + h * 0.5, z - 0.013, w * 0.76, h - 0.014, d + 0.01, 0xf4dea1);
  for (const k of [0.13, 0.71, 0.81]) {
    f.box('brass', x, y + k * h, z + d * 0.5, w * 0.96, 0.011, 0.008, gold);
  }
}

function furniture(f: Frame, w: number, d: number, h: number, detailed: boolean) {
  f.box('timber', 0, h - 0.061, 0, w, 0.122, d, 0xd09c73, 0.017);
  f.box('brass', 0, h - 0.114, 0, w - 0.006, 0.018, d + 0.009, gold);
  f.box('timber', 0, h - 0.179, 0, w - 0.18, 0.152, d - 0.15, walnut);
  for (const side of [-1, 1]) for (const edge of [-1, 1]) {
    const x = side * (w / 2 - 0.215), z = edge * (d / 2 - 0.205);
    f.rod('timber', [x, 0, z], [x, h - 0.19, z], 0.088, walnut, 8, 1.46);
    for (const y of [0.081, h - 0.275]) {
      f.rod('brass', [x, y - 0.022, z], [x, y + 0.021, z], y < 0.2 ? 0.109 : 0.13, 0xe4bb7b, 10);
    }
  }
  if (!detailed) return;
  for (const x of [-1, 1]) {
    const at = x * (w / 2 - 0.68);
    f.box('timber', at, h * 0.4, 0, 0.98, h * 0.77, d - 0.33, smoke);
    for (let i = 0; i < 3; i++) {
      const y = 0.193 + 0.21 * i;
      f.box('timber', at, y, d / 2 - 0.11, 0.92, 0.193, 0.155, oak, 0.008);
      f.box('timber', at, y, d / 2 - 0.02, 0.78, 0.133, 0.039, walnut);
      f.rod('brass', [at, y, d / 2 - 0.01], [at, y, d / 2 + 0.06], 0.031, gold, 10, 1.41);
    }
  }
}

export function papers(f: Frame, root: T.Group, art: Atelier, x: number, y: number, z: number, n: number) {
  const roll = random(129 + n * 20 + Math.abs(Math.round(f.z * 193)));
  for (let i = 0; i < n; i++) {
    const px = x + roll() * 0.31, pz = z + roll() * 0.24, h = y + 0.006 + 0.0028 * i;
    art.panel(root, art.ink, f.at(px, h, pz), 0.265, 0.35, f.yaw + roll() * 0.65 - 0.325, -half);
  }
}

export function penStand(f: Frame, x: number, h: number, z: number) {
  f.rod('brass', [x, h, z], [x, h + 0.035, z], 0.115, gold);
  f.rod('iron', [x, h + 0.036, z], [x, h + 0.12, z], 0.074, smoke, 10, 0.7);
  f.rod('brass', [x, h + 0.12, z], [x, h + 0.149, z], 0.047, gold);
  f.rod('paint', [x, h + 0.099, z], [x + 0.22, h + 0.56, z], 0.006, pale);
  for (let i = 0; i < 19; i++) {
    const y = h + 0.222 + i * 0.016, px = x + 0.06 + 0.0075 * i, t = Math.sin(i / 19 * Math.PI);
    for (const side of [-1, 1]) f.rod('paint', [px, y, z], [px + (0.026 + side * 0.044) * t, y + 0.061 * t, z],
      0.008, pale, 4, 0.36);
  }
}

function sword(f: Frame, x: number, y: number, z: number, size: number) {
  const tip = y + size;
  f.rod('iron', [x, y + size * 0.22, z], [x, tip, z], 0.05, 0xe1decd, 4, 0.07);
  f.rod('timber', [x, y, z], [x, y + size * 0.23, z], 0.032, walnut);
  f.rod('brass', [x - 0.17, y + size * 0.21, z], [x + 0.17, y + size * 0.21, z], 0.026, gold);
  f.rod('brass', [x, y - 0.07, z], [x, y + 0.027, z], 0.041, gold, 9, 0.61);
}

function books(f: Frame, width: number, d: number, h: number, rich: boolean) {
  const rand = random(Math.floor((f.x + 100) * 7 + f.z));
  const rows = Math.floor(h / 0.47);
  f.box('timber', 0, h / 2, -d * 0.37, width, h, d * 0.25, smoke);
  for (let j = 0; j <= rows; j++) {
    const y = j * (h - 0.122) / rows + 0.052;
    f.box('timber', 0, y, 0, width, 0.085, d, oak);
    if (j === rows) continue;
    const inset = 0.1;
    for (let x = -width / 2 + 0.21; x < width / 2 - 0.17;) {
      const w = (rich ? 0.11 : 0.215) * (0.6 + rand() * 0.96);
      const bookH = (0.64 + rand() * 0.34) * ((h - 0.122) / rows - 0.086);
      const tint = [0x66231e, 0x244542, 0x47475a, 0xbb7d45, 0x98533f, 0x7f6954, 0x763529][Math.floor(rand() * 7)];
      if (rand() > 0.042) {
        const dz = d * 0.5 - inset - rand() * 0.057;
        if (rich) volume(f, x, y + 0.048, dz - 0.11, w, bookH, tint, 0.31);
        else {
          f.box('timber', x, y + 0.048 + bookH / 2, dz - 0.1, w, bookH, 0.31, tint);
          f.box('brass', x, y + 0.048 + bookH * 0.78, dz + 0.056, w * 0.83, 0.023, 0.007, gold);
        }
      }
      x += w + 0.013;
    }
  }
  const count = Math.ceil(width / 1.74);
  for (let i = 0; i <= count; i++) {
    const x = (width - 0.12) * (i / count - 0.5);
    f.box('timber', x, h / 2, 0, 0.138, h, d + 0.04, walnut);
    f.box('brass', x, h / 2, d * 0.5 + 0.029, 0.028, h * 0.99, 0.024, gold);
  }
}

export function placeProp(art: Atelier, root: T.Group, b: Batch, prop: Prop) {
  const { x, y, z, h, kind, turn, hall } = prop;
  if (kind === 'core') return;
  const w = turn % 2 ? prop.d : prop.w, d = turn % 2 ? prop.w : prop.d;
  const f = new Frame(b, x, y, z, turn * half);
  const rich = ['office', 'muster'].includes(hall.id);
  art.shadow(root, [x, y + 0.031, z], prop.w * 1.81 + 1.1, prop.d * 1.63 + 1.2);
  switch (kind) {
    case 'pillar': {
      const r = w * 0.36;
      f.rod('stone', [0, 0.23, 0], [0, h - 0.45, 0], r, pale, 12, 0.89);
      for (let i = 0; i < 4; i++) {
        const dx = Math.sin(i * half) * r, dz = Math.cos(i * half) * r;
        f.rod('stone', [dx, 0.56, dz], [dx, h - 0.62, dz], 0.078, stone, 6);
      }
      for (const height of [0.19, h - 0.22]) f.box('stone', 0, height, 0, w, 0.46, w, stone);
      for (const height of [0.47, 0.65, h - 0.81, h - 0.52]) {
        f.rod('stone', [0, height - 0.072, 0], [0, height + 0.072, 0], r * 1.26, pale, 12);
      }
      break;
    }
    case 'plan':
    case 'table':
    case 'lectern':
    case 'desk': {
      furniture(f, w, d, h, kind === 'desk');
      if (kind === 'plan') {
        art.panel(root, art.scroll, f.at(0, h + 0.012, 0), 3.13, 2.06, 0, -half);
        for (const side of [-1, 1]) {
          f.rod('timber', [side * 1.61, h + 0.064, -1.09], [side * 1.61, h + 0.064, 1.09], 0.061, walnut, 16);
          for (const k of [-1, 1]) {
            candle(art, root, f, side * 1.89, h, k * 0.97, k > 0 ? 0.24 : 0.39);
            f.rod('brass', [side * 1.61, h + 0.064, k], [side * 1.61, h + 0.064, k * 1.16], 0.078, gold, 12);
          }
        }
        penStand(f, 1.85, h, 0);
      } else {
        if (d >= 1.5) papers(f, root, art, -w * 0.37, h, -0.21, rich ? 6 : 2);
        if (rich || kind === 'desk') {
          penStand(f, 0.73, h, -d * 0.26);
          candle(art, root, f, w * 0.39, h, -d * 0.32, 0.31);
          if (rich) {
            candle(art, root, f, w * 0.32, h, -d * 0.27, 0.49);
            candle(art, root, f, w * 0.375, h, -d * 0.063, 0.22);
            for (let i = 0; i < 3; i++) f.rod('paint', [-0.98, h + 0.067 + i * 0.054, -0.5],
              [-0.88, h + 0.067 + i * 0.054, 0.186], 0.056, 0xffe3ae, 12);
          }
        }
      }
      break;
    }
    case 'cabinet':
    case 'crate': {
      f.box('timber', 0, h / 2, 0, w, h, d, walnut, 0.015);
      for (const k of [-1, 1]) {
        f.box('timber', 0, h / 2 + (h / 2 - 0.06) * k, 0, w + 0.083, 0.123, d + 0.112, oak);
        f.box('iron', (w / 2 - 0.14) * k, h / 2, 0, 0.092, h + 0.022, d + 0.072, pale);
      }
      if (kind === 'crate') {
        for (const side of [-1, 1]) {
          f.box('timber', 0, h / 2, side * (d / 2 + 0.055), Math.hypot(w - 0.22, h - 0.28), 0.16, 0.09, oak, 0, -0.48);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const u = w / 4, x = (i - 1.5) * u;
          f.box('timber', x, h * 0.5, d * 0.5, u - 0.038, h - 0.28, 0.11, oak);
          f.box('timber', x, h * 0.5, d * 0.5 + 0.055, u - 0.142, h - 0.39, 0.047, walnut);
          f.rod('brass', [x, h * 0.52, d * 0.5 + 0.07], [x, h * 0.52, d * 0.5 + 0.16], 0.032, gold);
          f.ring('brass', x, h * 0.52 - 0.05, d * 0.5 + 0.14, 0.064, 0.012, gold);
        }
      }
      break;
    }
    case 'bookcase': books(f, w, d, h, rich); break;
    case 'bench':
    case 'bed':
      furniture(f, w, d, h * 0.74, false);
      f.box(kind === 'bed' ? 'paint' : 'timber', 0, h * 0.72, -d / 2 + 0.1, w, h * 0.57, 0.15,
        kind === 'bed' ? 0x32414a : oak);
      if (kind === 'bed') f.box('paint', 0, h * 0.81, 0, w * 0.92, 0.15, d * 0.76, 0x514b44, 0.064);
      break;
    case 'screen':
    case 'rack':
      f.box('timber', 0, h / 2, -d * 0.34, w, h, 0.12, smoke);
      for (const k of [-1, 1]) {
        f.box('timber', k * (w / 2 - 0.08), h / 2, 0, 0.17, h, d, oak);
        f.box('timber', 0, h / 2 + k * h * 0.364, 0, w, 0.12, d, walnut);
      }
      if (kind === 'rack') for (let dx = -w / 2 + 0.48; dx < w / 2 - 0.21; dx += 0.51) {
        sword(f, dx, h * 0.16, d * 0.23, h * (0.59 + 0.16 * Math.cos(dx * 4)));
      }
      break;
    case 'brazier':
      f.rod('iron', [0, 0.03, 0], [0, h * 0.73, 0], 0.28, 0x958470, 9, 0.41);
      f.rod('brass', [0, h * 0.7, 0], [0, h, 0], 0.14, gold, 12, 2.42);
      f.ring('iron', 0, h - 0.05, 0, 0.31, 0.051, 0x9a7667, true);
      for (let i = -3; i <= 3; i++) {
        f.rod('ember', [i * 0.07, h, 0], [i * 0.062, h + 0.31 + 0.19 * Math.cos(i * 4), 0], 0.093, gold, 7, 0.05);
      }
      art.halo(root, f.at(0, h + 0.21, 0), 3);
      break;
    case 'well':
    case 'tree': {
      const r = w * 0.49;
      f.rod('granite', [0, 0, 0], [0, h - 0.1, 0], r, pale, 18);
      f.ring('stone', 0, h, 0, r, 0.16, stone, true);
      f.rod(kind === 'tree' ? 'grass' : 'iron', [0, h - 0.11, 0], [0, h - 0.067, 0], r - 0.1, 0x697671, 22);
      if (kind === 'tree') {
        const rng = random(Math.round(x * z) + 43);
        f.rod('bark', [0, h, 0], [0.18, 9, 0.1], 0.34, 0x967354, 8, 0.12);
        for (let i = 0; i < 112; i++) {
          const theta = rng() * 6.28, y = 2.35 + rng() * 6.92;
          const size = 0.24 + (9.55 - y) * 0.24;
          const start: XYZ = [0.08, y, 0], end: XYZ = [size * Math.sin(theta), y - 0.4, size * Math.cos(theta)];
          f.rod('bark', start, end, 0.049, smoke, 5, 0.09);
          f.b.put(art.kit.scans.fern, 'fern', f.at(...end), [size, size, size], [0.1, theta, 0.39], 0x71885a);
        }
      } else {
        f.rod('stone', [0, h, 0], [0, 4.25, 0], 0.49, pale, 8, 0.47);
        f.rod('stone', [0, 3.71, 0], [0, 4.53, 0], 0.36, pale, 12, 3);
        f.ring('brass', 0, 4.51, 0, 1.07, 0.1, gold, true);
      }
      break;
    }
  }
}
