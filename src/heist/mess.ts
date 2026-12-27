import * as T from 'three';

import { Batch, type Swatch } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, pale, walnut } from './craft';
import { penStand } from './joinery';
import { drape } from './masonry';
import { props } from './plan';

// The two vacant sockets belong to the officers still at supper. Keep
// the hafts and bucklers above head height along the south wall.
function readyRack(f: Frame, vacant: number[]) {
  for (const y of [1.23, 2.77]) {
    f.box('timber', 0, y, 0, 3.65, 0.26, 0.08, oak);
    f.box('brass', 0, y + 0.092, 0.041, 3.65, 0.02, 0.012, gold);
    for (const k of [-1, 1]) f.box('iron', k * 1.727, y, 0, 0.137, 0.29, 0.11);
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.385;
    for (const y of [1.23, 2.77]) f.rod('brass', [x, y - 0.044, 0.08], [x, y + 0.044, 0.08], 0.076, gold);
    if (vacant.includes(i)) continue;
    f.rod('timber', [x, 1.06, 0.08], [x, 3.06, 0.08], 0.041, oak, 6);
    f.rod('brass', [x, 1.03, 0.08], [x, 1.18, 0.08], 0.05, gold, 6);
    f.rod('brass', [x, 2.94, 0.08], [x, 3.08, 0.08], 0.057, gold, 6);
    f.rod('iron', [x, 3.08, 0.08], [x, 3.21, 0.08], 0.04, pale, 4, 2.65);
    f.rod('iron', [x, 3.21, 0.08], [x, 3.61, 0.08], 0.106, pale, 4, 0.025);
  }
  for (const x of [-1.15, 1.15]) {
    f.rod('timber', [x, 2, 0.125], [x, 2, 0.16], 0.46, walnut, 16);
    f.rod('brass', [x, 2, 0.159], [x, 2, 0.181], 0.463, gold, 16);
    f.rod('iron', [x, 2, 0.18], [x, 2, 0.218], 0.414, pale, 16, 0.58);
    f.rod('brass', [x, 2, 0.216], [x, 2, 0.268], 0.136, gold, 10, 0.58);
  }
}

function offset(f: Frame, x: number, z: number, yaw = 0, y = 0) {
  return new Frame(f.b, ...f.at(x, y, z), f.yaw + yaw);
}

function lathe(f: Frame, m: Swatch, tint: number, profile: [number, number][], n = 12) {
  const vessel = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), n);
  f.b.put(vessel, m, f.at(0, 0, 0), undefined, f.spin, tint);
  vessel.dispose();
}

function handle(f: Frame, x: number, y: number, width: number, h: number, wire: number) {
  const grip = new T.TubeGeometry(new T.CubicBezierCurve3(
    new T.Vector3(x, y, 0), new T.Vector3(x + width, y + 0.042, 0),
    new T.Vector3(x + width, y - h, 0), new T.Vector3(x, y - h, 0)
  ), 8, wire, 5);
  f.b.put(grip, 'brass', f.at(0, 0, 0), undefined, f.spin, gold);
  grip.dispose();
}

function jug(f: Frame) {
  lathe(f, 'stone', 0xd88c6f, [[0.119, 0], [0.13, 0.031], [0.166, 0.091], [0.178, 0.143], [0.171, 0.215], [0.137, 0.26],
    [0.093, 0.321], [0.086, 0.397], [0.108, 0.426], [0.093, 0.426], [0.076, 0.399], [0, 0.247]], 16);
  f.rod('brass', [0, 0.166, 0], [0, 0.193, 0], 0.179, gold, 16, 0.986);
  lathe(f, 'brass', gold, [[0.088, 0.39], [0.113, 0.427], [0.092, 0.427]], 16);
  handle(f, 0.084, 0.361, 0.237, 0.207, 0.018);
}

function tankard(f: Frame) {
  lathe(f, 'timber', 0xc99e69, [[0.098, 0], [0.099, 0.048], [0.079, 0.199], [0.069, 0.199], [0.07, 0.138], [0, 0.138]]);
  for (const [y, r] of [[0.016, 0.101], [0.152, 0.088]]) f.rod('brass', [0, y, 0], [0, y + 0.02, 0], r, gold, 12);
  lathe(f, 'brass', gold, [[0.083, 0.189], [0.082, 0.205], [0.067, 0.205], [0.067, 0.19]]);
  handle(f, 0.081, 0.168, 0.123, 0.123, 0.014);
}

function trencher(f: Frame) {
  lathe(f, 'stone', 0xeee5d7, [[0.106, 0], [0.192, 0.039], [0.214, 0.044],
    [0.21, 0.053], [0.182, 0.048], [0.107, 0.018], [0, 0.018]], 16);
}

function setting(f: Frame, served = false) {
  f.box('leaf', 0, 0.003, 0, 0.61, 0.006, 0.492, 0x948673);
  for (const k of [-1, 1]) f.box('leaf', k * 0.265, 0.007, 0, 0.016, 0.002, 0.492, 0x6a2730);
  trencher(offset(f, 0, 0, 0, 0.007));
  if (served) {
    f.rod('leaf', [0, 0.024, 0], [0, 0.032, 0], 0.108, 0x68331c, 16, 1.11);
    for (const [x, z] of [[-0.04, 0.043], [0.012, -0.062], [-0.067, 0.002]]) {
      f.box('leaf', x, 0.034, z, 0.025, 0.021, 0.022, x > 0 ? 0xb68344 : 0x9e471b);
    }
  }
  // A wooden spoon left across the raised lip.
  const spoon = new T.SphereGeometry(1, 8, 4);
  f.b.put(spoon, 'timber', f.at(0.041, 0.038, 0.01), [0.039, 0.013, 0.06], f.spin, oak);
  spoon.dispose();
  f.rod('timber', [0.048, 0.038, 0.047], [0.161, 0.081, 0.238], 0.01, oak, 6, 1.28);
}

function apple(f: Frame, x: number, z: number, y: number, red: boolean) {
  const fruit = new T.SphereGeometry(1, 10, 6);
  f.b.put(fruit, 'leaf', f.at(x, y + 0.051, z), [0.054, 0.052, 0.057], f.spin, red ? 0x8c2c21 : 0x837535);
  fruit.dispose();
  f.rod('timber', [x, y + 0.092, z], [x + 0.014, y + 0.129, z], 0.005, walnut, 5);
  f.rod('leaf', [x, y + 0.104, z], [x - 0.047, y + 0.127, z - 0.022], 0.013, 0x55703d, 4, 0.2);
}

function board(f: Frame) {
  f.box('timber', 0, 0.024, 0, 1.15, 0.048, 0.583, 0xffda93, 0.015);
  // Carve the diagonal scores into the crust so they catch the light.
  const loaf = new T.SphereGeometry(1, 32, 12, 0, 2 * Math.PI, 0, half);
  const p = loaf.attributes.position, colors = new Float32Array(p.count * 3), crust = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = x + z * 0.27;
    const cut = Math.abs(u) < 0.744 && y > 0.497 && Math.cos(14 * u) < -0.683;
    p.setY(i, y * (cut ? 0.867 : 1 + 0.021 * Math.sin(x * 12 + z * 5)));
    crust.set(cut ? 0xffda8c : y > 0.49 ? 0xe39a49 : 0xffc569).toArray(colors, i * 3);
  }
  loaf.setAttribute('color', new T.BufferAttribute(colors, 3));
  loaf.computeVertexNormals();
  f.b.put(loaf, 'stone', f.at(-0.192, 0.048, -0.049), [0.259, 0.144, 0.161], f.spin);
  loaf.dispose();
  apple(f, 0.227, -0.092, 0.048, true);
  apple(f, 0.305, 0.009, 0.048, false);
  apple(f, 0.173, 0.037, 0.048, true);
  const blade = offset(f, 0.048, 0.202, 0.049, 0.048);
  blade.box('iron', -0.14, 0.009, 0, 0.28, 0.009, 0.054, pale);
  blade.rod('timber', [0, 0.019, 0], [0.18, 0.019, 0], 0.019, walnut);
  blade.box('brass', 0, 0.021, 0, 0.021, 0.042, 0.071, gold);
}

function steam(f: Frame) {
  // The live valve stem in Hands starts 46 mm above this table.
  f.rod('brass', [0, 0, 0.72], [0, 0.041, 0.72], 0.181, gold, 16);
  f.rod('iron', [0, 0.031, 0.72], [0, 0.046, 0.72], 0.085, pale, 8);
  f.rod('brass', [0, 0.049, 0.602], [0, 0.049, -0.24], 0.047, gold, 10);
  f.rod('brass', [0, 0.049, -0.24], [1.424, 0.049, -0.24], 0.047, gold, 10);
  for (const x of [0, 0.688, 1.017]) {
    f.rod('iron', [x - 0.055, 0.068, -0.24], [x + 0.055, 0.068, -0.24], 0.068, pale);
  }
  const tank = offset(f, 1.424, -0.24);
  lathe(tank, 'iron', pale, [[0.33, 0], [0.33, 0.063], [0.305, 0.085], [0.305, 0.506],
    [0.257, 0.592], [0.183, 0.63], [0, 0.657]], 16);
  for (const y of [0.163, 0.474]) tank.rod('brass', [0, y, 0], [0, y + 0.039, 0], 0.316, gold, 16);
  tank.rod('brass', [0, 0.631, 0], [0, 0.711, 0], 0.063, gold, 8);
  const dial = offset(f, 0.688, -0.24, 0, 0.497);
  dial.rod('brass', [0, -0.454, 0], [0, -0.169, 0], 0.048, gold);
  dial.rod('brass', [0, 0, -0.04], [0, 0, 0.031], 0.206, gold, 20);
  dial.rod('leaf', [0, 0, 0.029], [0, 0, 0.037], 0.178, pale, 20);
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.429;
    dial.box('leaf', Math.sin(a) * 0.139, Math.cos(a) * 0.139, 0.039,
      0.013, i % 2 ? 0.041 : 0.026, 0.003, i > 2 ? 0xb42921 : 0x262729, 0, -a);
  }
  dial.rod('iron', [0, 0, 0.052], [0.088, 0.078, 0.052], 0.016, pale, 6, 0.13);
}

function messTable(f: Frame) {
  if (f.x === 32 && f.z < 0) {
    steam(f);
  } else if (f.z < 0) {
    jug(offset(f, -1.03, -0.18, 2.6));
    jug(offset(f, -0.535, 0.119, -0.43));
    for (let i = 0; i < 5; i++) trencher(offset(f, 0.415, 0.04, 0, 0.023 * i));
    for (const x of [1.071, 1.453, 1.837]) tankard(offset(f, x, -0.079, 0.276));
  } else {
    for (const k of [-1, 1]) {
      setting(offset(f, k * 0.724, -0.712, Math.PI + k * 0.097), k < 0 && f.x === 56);
      tankard(offset(f, k * 1.193, -0.583, k > 0 ? -0.379 : 3.27));
    }
    jug(offset(f, 1.32, 0.098, -0.429));
    if (f.x === 56) {
      board(offset(f, -0.127, -0.017, -0.104));
      setting(offset(f, -1.35, 0.576, 0.205), true);
      tankard(offset(f, -0.884, 0.591, -0.332));
    }
  }
}

function sandglass(f: Frame) {
  for (const y of [0, 0.542]) {
    f.rod('timber', [0, y, 0], [0, y + 0.053, 0], 0.207, oak, 12);
    f.rod('brass', [0, y + 0.02, 0], [0, y + 0.033, 0], 0.211, gold, 12);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3, x = Math.sin(a) * 0.17, z = -Math.cos(a) * 0.17;
    f.rod('brass', [x, 0.053, z], [x, 0.542, z], 0.013, gold);
    for (const y of [0.043, 0.489]) f.rod('brass', [x, y, z], [x, y + 0.063, z], 0.023, gold);
  }
  lathe(f, 'leaf', 0xa88a5e, [[0.09, 0.053], [0.125, 0.084], [0.13, 0.12], [0.119, 0.148], [0.014, 0.289],
    [0.014, 0.309], [0.119, 0.447], [0.13, 0.475], [0.125, 0.511], [0.09, 0.542]], 16);
  f.rod('brass', [0, 0.284, 0], [0, 0.314, 0], 0.026, gold);
}

function watchCabinet(f: Frame) {
  // Leave the watch list alone on its blotter, visible from both approaches.
  f.box('timber', 0, 0.009, 0.191, 1.068, 0.018, 0.657, 0x36695e);
  for (const k of [-1, 1]) f.box('brass', k * 0.509, 0.019, 0.191, 0.011, 0.002, 0.636, gold);
  sandglass(offset(f, 1.08, 0.031));
  const ledgers = [0x553331, 0x36434c, 0x643d30];
  for (const [i, hide] of ledgers.entries()) {
    const book = offset(f, -1.353, 0.091, -0.21 + i * 0.271, 0.117 * i);
    book.box('leaf', 0, 0.059, 0, 0.558, 0.095, 0.393, 0xa58060);
    for (const y of [0.03, 0.058, 0.072, 0.088]) book.box('leaf', 0, y, 0, 0.561, 0.002, 0.393, 0x70513d);
    for (const y of [0.006, 0.111]) book.box('leaf', 0, y, 0, 0.582, 0.012, 0.416, hide);
    book.box('leaf', 0, 0.059, 0.197, 0.58, 0.114, 0.028, hide);
    for (const x of [-0.231, -0.186, 0.186, 0.231]) book.box('brass', x, 0.059, 0.212, 0.012, 0.114, 0.006, gold);
  }
}

// Draw the small objects together without adding them to either shadow
// pass. The existing tables and cabinet still cast their full silhouettes.
export function watchMess(art: Atelier, root: T.Group) {
  const b = new Batch();
  for (const prop of props) {
    if (prop.hall.id !== 'watch') continue;
    const { x, y, z, h, turn, kind } = prop;
    if (kind === 'table') messTable(new Frame(b, x, y + h, z, turn * half));
    if (kind === 'cabinet') {
      const top = new Frame(b, x, y + h + 0.0015, z, turn * half);
      watchCabinet(top);
      penStand(top, -0.747, 0, -0.102);
    }
  }
  for (const x of [40.98, 47.02]) drape(art, root, b, [x, 5.33, -9.672], 0, 3.59, 3).castShadow = false;
  readyRack(new Frame(b, 34.28, 0.93, 15.742, Math.PI), []);
  readyRack(new Frame(b, 56.45, 0.93, 15.742, Math.PI), [-1, 1]);
  b.bake(art.kit, root, false);
}
