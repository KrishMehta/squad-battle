import type { Group } from 'three';

import type { Batch } from '../scene/kit';
import { Atelier, Frame, gold, half, pale, stone } from './craft';
import { roundel } from './halls';
import { drape } from './masonry';

function lancet(f: Frame, lit: boolean) {
  f.box('dark', 0, 0, 0, 0.657, 1.774, 0.068);
  f.rod('dark', [0, 0.887, -0.017], [0, 0.887, 0.034], 0.328, 0xffffff, 12);
  if (lit) {
    f.box('ember', 0, 0.026, 0.04, 0.352, 1.46, 0.02);
    f.rod('ember', [0, 0.747, 0.031], [0, 0.747, 0.05], 0.176, gold, 12);
    for (const y of [-0.275, 0.53]) f.box('iron', 0, y, 0.077, 0.486, 0.063, 0.04);
    f.box('iron', 0, 0.107, 0.076, 0.063, 1.711, 0.036);
  }
  for (const s of [-1, 1]) f.box('stone', s * 0.398, 0, 0, 0.169, 1.86, 0.251, pale);
  f.box('stone', 0, -0.904, 0, 1.119, 0.154, 0.375, pale);
  f.ring('stone', 0, 0.88, 0.028, 0.397, 0.106, pale, false, Math.PI);
}

// Corbel the watch rooms out from the parapet. The slates overlap on
// the steep conical roofs, with a metal cap and weather vane at the top.
function turret(b: Batch, x: number, z: number, h: number) {
  const f = new Frame(b, x, h, z);
  f.rod('granite', [0, -5.91, 0], [0, -3.78, 0], 0.82, stone, 16, 2.21);
  f.rod('granite', [0, -3.88, 0], [0, 0.07, 0], 1.82, pale, 16);
  for (const y of [-3.724, -3.451, -0.304, -0.016]) {
    f.rod('stone', [0, y - 0.08, 0], [0, y + 0.097, 0], 1.907, pale, 16, 1.038);
  }
  for (let n = 0; n < 8; n++) {
    const a = n * Math.PI / 4;
    const dx = Math.sin(a), dz = Math.cos(a);
    if (x * dx + (z - 22) * dz > 12) continue;
    lancet(new Frame(b, x + 1.804 * dx, h - 1.948, z + 1.804 * dz, a), n % 3 !== 1);
  }
  f.rod('timber', [0, 0.014, 0], [0, 0.316, 0], 1.845, 0x845d47, 16, 1.191);
  for (let i = 0; i < 7; i++) {
    const r = 2.267 - i * 0.303, y = 0.307 + i * 0.874;
    f.rod('stone', [0, y, 0], [0, y + 0.926, 0], r, 0x465465, 16, 1 - 0.372 / r);
  }
  f.rod('brass', [0, 6.19, 0], [0, 7.4, 0], 0.244, gold, 10, 0.079);
  f.rod('iron', [0, 6.81, 0], [0, 8.14, 0], 0.05);
  f.rod('brass', [0, 8.05, 0], [0, 8.321, 0], 0.099, gold, 8, 0.03);
  f.rod('brass', [-0.613, 7.797, 0], [0.626, 7.797, 0], 0.034);
  f.rod('brass', [-0.567, 7.797, 0], [-0.951, 7.797, 0], 0.209, gold, 4, 0.02);
  f.box('iron', 0.598, 7.797, 0, 0.289, 0.289, 0.066, pale, 0, Math.PI / 4);
}

function gate(art: Atelier, root: Group, f: Frame, radius: number) {
  f.ring('stone', 0, 4.25, 0.046, radius + 0.57, 0.203, pale, false, Math.PI);
  f.ring('brass', 0, 4.25, 0.18, radius + 0.41, 0.038, gold, false, Math.PI);
  for (const k of [-1, 1]) {
    const x = k * (radius + 0.562);
    f.box('stone', x, 2.131, -0.069, 0.416, 4.26, 0.396, pale);
    f.box('stone', x, 4.13, 0.048, 0.812, 0.355, 0.551, pale);
    f.box('brass', x, 3.906, 0.077, 0.662, 0.052, 0.515, gold);
    f.box('stone', x, 0.52, -0.101, 0.692, 1.04, 0.504, stone);
    f.box('stone', x, 1.021, -0.11, 0.739, 0.157, 0.539, pale);
    for (const dx of [3.39, 10.41, 14.87]) {
      lancet(new Frame(f.b, ...f.at(dx * k, 9.587, -0.122), f.yaw), dx !== 14.87);
    }
    drape(art, root, f.b, f.at(5.381 * k, 11.735, 0.265), f.yaw, 7.151, 3);
    f.box('stone', k * 7.013, 6.509, -0.109, 0.737, 12.98, 0.549, stone);
    for (const y of [0.722, 3.52, 7.91, 11.739]) f.box('stone', k * 7.013, y, -0.072, 0.985, 0.451, 0.651, pale);
  }
  f.box('stone', 0, 11.889, -0.064, 51.9, 0.293, 0.441, pale, 0, 0, 3.1);
  f.box('stone', 0, 11.47, -0.104, 51.9, 0.111, 0.369, pale, 0, 0, 3.1);
  f.box('stone', 0, 12.99, -0.096, 51.9, 0.207, 0.605, pale, 0, 0, 3.1);
  roundel(art, root, f, 9.68, 2.392);
}

export function court(art: Atelier, root: Group, b: Batch) {
  gate(art, root, new Frame(b, 0, 0, -9.628), 2.7);
  gate(art, root, new Frame(b, 0, 0, 53.628, Math.PI), 3);
  for (const k of [-1, 1]) {
    turret(b, k * 21.839, -10.422, 17.432);
    turret(b, k * 23.741, 54.023, 16.422);
    for (let i = 0; i < 7; i++) {
      const z = -1.43 + 8.09 * i;
      lancet(new Frame(b, k * 25.743, 9.99, z, -k * half), i % 3 !== 2);
    }
    for (const y of [8.79, 11.69, 12.93]) {
      b.box('stone', [k * 25.707, y, 22], [0.369, 0.27, 64], 0, stone, [0, 0, 0], [15, 0.13]);
    }
    for (const z of [3, 21, 39]) drape(art, root, b,
      [k * 19.79, 7.67, z], -k * half, 4.98, z === 21 ? 3 : 0);
  }
}
