import * as T from 'three';

import { Batch, random } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, pale, smoke, walnut } from './craft';
import { rose, sheet, stamp } from './paper';

const parchment = 0xead2a3;
const wax = 0xb22d25;
const gilt = 0xffdf96;

// Pressed and stitched leather. The two official letters sit on top of
// the blotter, so keep the tooling outside the part covered by paper.
function tooling() {
  const c = sheet(768, 448), rng = random(117);
  const leather = c.createRadialGradient(312, 236, 21, 352, 230, 430);
  leather.addColorStop(0, '#436056');
  leather.addColorStop(0.83, '#264339');
  leather.addColorStop(1, '#0e2019');
  c.fillStyle = leather;
  c.fillRect(0, 0, 768, 448);
  for (let i = 0; i < 44000; i++) {
    c.fillStyle = rng() < 0.5 ? '#1c0f0736' : '#e6c89217';
    c.fillRect(rng() * 768, rng() * 448, 1 + rng() * 3, 1.4);
  }
  c.strokeStyle = '#d3b371';
  for (const n of [6, 18, 23]) {
    c.setLineDash(n === 6 ? [5, 3] : []);
    c.lineWidth = n === 18 ? 2.2 : 1.1;
    c.strokeRect(n, n, 768 - 2 * n, 448 - 2 * n);
  }
  for (const x of [23, 745]) for (const y of [23, 425]) {
    c.save();
    c.translate(x, y);
    c.scale(x > 300 ? -1 : 1, y > 200 ? -1 : 1);
    for (const r of [23, 29, 36]) {
      c.beginPath(); c.arc(0, 0, r, 0, half); c.stroke();
    }
    c.restore();
  }
  stamp(c, 384, 63, 94, '#d7b875');
  return c;
}

function plumage() {
  const c = sheet(160, 512), rng = random(139);
  c.lineCap = 'round';
  for (let i = 1; i < 310; i++) {
    const s = i / 310, width = Math.pow(Math.sin(s * Math.PI), 0.57);
    const y = 497 - s * 451, x = 71 + 46 * s * s;
    for (const sign of [-1, 1]) {
      const size = width * (0.91 + rng() * 0.09) * (i % 91 < 4 ? 0.47 : 1);
      c.strokeStyle = sign < 0 ? (i % 4 ? '#e5dfc4' : '#a5997f') : (i % 5 ? '#f8f3d4' : '#d3c7aa');
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + sign * 29 * size, y - 13 * size, x + sign * (58 - 12 * sign) * size, y - 93 * size);
      c.stroke();
    }
  }
  c.strokeStyle = '#fff3cf'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(71, 512); c.quadraticCurveTo(64, 268, 116, 43); c.stroke();
  return c;
}

function inkwell(root: T.Group, art: Atelier, f: Frame) {
  f.rod('brass', [0, 0, 0], [0, 0.024, 0], 0.126, gilt, 16, 0.85);
  f.rod('iron', [0, 0.022, 0], [0, 0.087, 0], 0.089, 0x7a7686, 12, 1.11);
  f.rod('iron', [0, 0.086, 0], [0, 0.139, 0], 0.1, 0x7a7686, 12, 0.53);
  f.ring('brass', 0, 0.137, 0, 0.055, 0.009, gilt, true);
  f.ring('brass', 0, 0.041, 0, 0.091, 0.005, gold, true);
  f.rod('leaf', [0, 0.13, 0], [0.218, 0.578, 0], 0.005, pale, 6, 0.39);
  const vane = art.print('quill', plumage);
  vane.alphaTest = 0.31;
  const quill = art.panel(root, vane, f.at(0.15, 0.443, 0), 0.147, 0.47, f.yaw, 0, -0.449);
  quill.castShadow = true;
  art.shadow(root, f.at(0, 0.003, 0), 0.5, 0.37);
}

function taper(art: Atelier, root: T.Group, f: Frame, h: number) {
  const y = h - 0.166;
  f.rod('brass', [0, 0, 0], [0, 0.043, 0], 0.122, gilt, 18, 0.42);
  f.rod('brass', [0, 0.041, 0], [0, 0.093, 0], 0.043, gilt, 14, 0.64);
  f.rod('brass', [0, 0.088, 0], [0, 0.133, 0], 0.028, gilt, 14, 3.9);
  f.ring('brass', 0, 0.132, 0, 0.105, 0.009, gilt, true);
  f.rod('brass', [0, 0.13, 0], [0, 0.167, 0], 0.062, gilt, 14);
  f.rod('leaf', [0, 0.166, 0], [0, h, 0], 0.046, 0xe6c08f, 16);
  for (let i = 0; i < 5; i++) {
    const x = 0.044 * Math.sin(2.43 * i), z = 0.044 * Math.cos(2.43 * i);
    f.rod('leaf', [x, h, z], [x, h - y * (0.23 + 0.11 * i), z], 0.007, 0xdbb487, 6, 0.61);
  }
  f.rod('dark', [0, h, 0], [0, h + 0.036, 0], 0.004);
  f.rod('ember', [0, h + 0.011, 0], [0, h + 0.039, 0], 0.009, gilt, 9, 2.55);
  f.rod('ember', [0, h + 0.038, 0], [0.011, h + 0.112, 0], 0.023, gilt, 9, 0.02);
  art.halo(root, f.at(0, h + 0.048, 0), 0.84);
  art.shadow(root, f.at(0, 0.003, 0), 0.51, 0.38);
}

function bundle(f: Frame) {
  // Three hollow rolls in a triangular stack, bound with two waxed tapes.
  for (const [x, y, d] of [[-0.059, 0.059, 0.318], [0.059, 0.059, 0.36], [0, 0.16, 0.335]]) {
    f.rod('leaf', [x, y, -d], [x, y, d], 0.057, y > 0.1 ? parchment : 0xdac099, 16);
    for (const s of [-1, 1]) {
      const z = d * s;
      for (const r of [0.052, 0.041, 0.031]) f.ring('paint', x, y, z, r, 0.002, 0xb18a68);
      f.rod('dark', [x, y, z], [x, y, z + 0.002 * s], 0.024, walnut, 14);
      f.rod('leaf', [x, y, s * 0.176], [x, y, s * 0.22], 0.059, 0x79222b, 16);
      f.rod('brass', [x, y, s * 0.185], [x, y, s * 0.19], 0.06, gold, 16);
    }
  }
}

function folio(f: Frame, cover: number) {
  f.box('leaf', 0, 0.053, 0, 0.417, 0.082, 0.572, parchment);
  for (const y of [0.011, 0.095]) f.box('timber', 0, y, 0, 0.46, 0.022, 0.61, cover, 0.005);
  f.box('timber', -0.213, 0.053, 0, 0.057, 0.107, 0.608, cover, 0.022);
  for (const s of [-1, 1]) {
    f.box('brass', s * 0.173, 0.107, 0, 0.005, 0.004, 0.506, gilt);
    f.box('brass', 0, 0.107, s * 0.251, 0.35, 0.004, 0.005, gilt);
    for (const z of [0.168, 0.244]) f.box('brass', -0.216, 0.054, s * z, 0.064, 0.113, 0.015, gilt);
    for (const u of [-1, 1]) f.box('brass', s * 0.179, 0.108, u * 0.266, 0.1, 0.009, 0.08, gilt, 0.002);
  }
  f.ring('brass', 0, 0.11, -0.035, 0.111, 0.005, gilt, true);
  for (let i = 0; i < 5; i++) f.box('paint', 0, 0.029 + i * 0.012, 0.287, 0.414, 0.0017, 0.003, 0xd9c8a5);
  for (const s of [-1, 1]) {
    f.rod('brass', [0, 0.11, -0.029], [0.086 * s, 0.11, -0.084], 0.011, gilt, 4, 0.09);
    f.rod('brass', [0, 0.11, -0.026], [0.059 * s, 0.11, -0.039], 0.01, gilt, 4, 0.09);
  }
  f.rod('brass', [0, 0.11, -0.056], [0, 0.11, 0.046], 0.01, gilt, 5, 0.03);
  f.box('leaf', 0.089, 0.051, 0.33, 0.039, 0.009, 0.093, 0x88221b);
}

function dispatches(f: Frame) {
  for (let i = 0; i < 6; i++) {
    const tint = i % 2 ? 0xe0c9a2 : 0xbd9b6b;
    const letter = new Frame(f.b, ...f.at(i % 3 * 0.005, i * 0.011, i % 2 * 0.01), f.yaw + i % 3 * 0.02);
    letter.box('leaf', 0, 0.006, 0, 0.41, 0.011, 0.279, tint);
    if (i < 5) continue;
    for (const k of [-1, 1]) letter.rod('paint', [k * 0.202, 0.011, -0.135], [0, 0.012, 0.031], 0.002, smoke);
  }
  f.box('leaf', 0, 0.037, 0, 0.039, 0.074, 0.304, 0x7a101c);
  f.rod('leaf', [0, 0.071, 0.029], [0, 0.084, 0.029], 0.045, wax, 14);
  f.ring('leaf', 0, 0.085, 0.029, 0.033, 0.003, 0xda6031, true);
}

function compass(root: T.Group, art: Atelier, f: Frame) {
  const dial = art.print('compass', () => {
    const c = sheet(256, 256);
    c.fillStyle = '#e4c992';
    c.beginPath(); c.arc(128, 128, 127, 0, 2 * Math.PI); c.fill();
    rose(c, 128, 128, 98);
    c.translate(128, 128);
    c.strokeStyle = '#553f29'; c.lineWidth = 2;
    for (let i = 0; i < 64; i++) {
      c.rotate(Math.PI / 32);
      c.beginPath(); c.moveTo(0, 124); c.lineTo(0, i % 4 ? 117 : 111); c.stroke();
    }
    return c;
  });
  dial.alphaTest = 0.5;
  f.rod('brass', [0, 0, 0], [0, 0.043, 0], 0.155, gilt, 32);
  f.ring('brass', 0, 0.047, 0, 0.151, 0.011, gilt, true);
  f.ring('brass', 0, 0.027, -0.18, 0.033, 0.008, gilt, true);
  art.panel(root, dial, f.at(0, 0.046, 0), 0.3, 0.3, f.yaw, -half);
  for (const s of [-1, 1]) {
    f.rod('leaf', [0, 0.052, 0], [s * 0.047, 0.053, s * 0.12], 0.013, s === 1 ? 0xb9c6cc : wax, 4, 0.01);
  }
  f.rod('brass', [0, 0.046, 0], [0, 0.071, 0], 0.015, gold);
  art.shadow(root, f.at(0, 0.003, 0), 0.63, 0.49);
}

function armillary(f: Frame) {
  f.rod('timber', [0, 0, 0], [0, 0.064, 0], 0.28, walnut, 24, 0.78);
  f.ring('brass', 0, 0.06, 0, 0.21, 0.017, gold, true);
  f.rod('brass', [0, 0.06, 0], [0, 0.2, 0], 0.105, gilt, 12, 0.46);
  const center = f.at(0, 0.498, 0);
  f.rod('brass', [-0.151, 0.143, 0], [0.151, 0.853, 0], 0.013, gold);
  f.rod('brass', [0, 0.152, 0], [0, 0.24, 0], 0.041, gold, 8, 0.72);
  f.ring('brass', 0, 0.498, 0, 0.34, 0.025, gilt);
  for (let i = 0; i < 4; i++) {
    const q = f.spin.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(0, i * Math.PI / 4, -0.4, 'ZYX')));
    f.b.hoop('brass', center, 0.299, 0.008, q, 32, 5, gold);
  }
  f.b.hoop('brass', center, 0.318, 0.02, [half, 0, -0.4], 32, 6, gilt);
  f.b.hoop('iron', center, 0.302, 0.015, [1.03, 0, 0.24], 32, 6, pale);
  const world = new T.IcosahedronGeometry(0.103, 2);
  f.b.put(world, 'iron', center, [1, 1, 1], f.spin, 0x88bfd1);
  world.dispose();
  f.ring('brass', 0, 0.498, 0, 0.105, 0.006, gilt, true);
}

export function studyDesk(root: T.Group, art: Atelier, top: Frame, personal: boolean) {
  const at = (x: number, z: number, a = 0, y = 0) => new Frame(top.b, ...top.at(x, y, z), a);
  inkwell(root, art, at(personal ? 0.638 : 0.723, personal ? -0.168 : -0.447, personal ? 2.825 : 0));
  for (const [x, z, h] of [[1.74, -0.55, 0.394], [1.4, -0.49, 0.56], [1.62, -0.103, 0.287]]) {
    taper(art, root, at(x * (personal ? 0.72 : 1), z), h);
  }
  if (personal) {
    // The unsent letter refers to the damaged binding and the ink beside it.
    folio(at(0.136, -0.445, -0.199), 0x804039);
    folio(at(0.118, -0.418, 0.044, 0.109), 0x446562);
    art.shadow(root, top.at(0.131, 0.003, -0.408), 0.96, 1.09);
    armillary(at(-0.967, -0.31, 0.23));
    dispatches(at(-0.875, 0.419, -0.196));
    art.shadow(root, top.at(-0.875, 0.003, 0.419), 0.74, 0.67);
    art.shadow(root, top.at(-0.963, 0.003, -0.31), 1.17, 0.88);
    return;
  }
  top.box('timber', -0.089, 0.006, 0.332, 1.446, 0.012, 0.864, smoke, 0.004);
  const pad = art.print('leather', tooling);
  pad.roughness = 0.58;
  art.panel(root, pad, top.at(-0.089, 0.013, 0.332), 1.44, 0.858, 0, -half);
  bundle(at(-1.036, 0.061, -0.169));
  art.shadow(root, top.at(-1.021, 0.003, 0.064), 0.56, 1.13);
  folio(at(-1.623, -0.391, 0.113), 0x8c4137);
  art.shadow(root, top.at(-1.623, 0.003, -0.391), 0.91, 1.04);
  dispatches(at(-1.612, 0.256, -0.126));
  art.shadow(root, top.at(-1.613, 0.003, 0.247), 0.74, 0.67);
  compass(root, art, at(-0.154, -0.414, 0.17));
  // Hinged brass dividers and a graduated straightedge.
  const f = at(1.092, 0.287, 0.224);
  for (const s of [-1, 1]) {
    f.rod('brass', [0, 0.021, -0.223], [0.129 * s, 0.021, 0.194], 0.026, gilt, 8, 0.52);
    f.rod('iron', [0.129 * s, 0.021, 0.195], [0.158 * s, 0.021, 0.291], 0.014, pale, 6, 0.04);
  }
  f.rod('brass', [0, 0, -0.223], [0, 0.054, -0.223], 0.044, gilt, 16);
  f.ring('brass', 0, 0.021, -0.301, 0.046, 0.009, gilt, true);
  const rule = at(1.689, 0.381, -0.168);
  art.shadow(root, rule.at(0, 0.003, 0), 1.09, 0.21).rotation.y = rule.yaw;
  rule.box('brass', 0, 0.009, 0, 0.76, 0.018, 0.091, gilt, 0.004);
  for (let i = -18; i <= 18; i++) rule.box('dark', i * 0.02, 0.019, 0.023, 0.003, 0.002, i % 5 ? 0.017 : 0.042);
  for (const k of [-1, 1]) {
    top.box('brass', k * 2.151, 0, 0, 0.009, 0.005, 1.68, gilt);
    top.box('brass', 0, 0, k * 0.837, 4.315, 0.005, 0.009, gilt);
    top.box('timber', k * 1.567, -0.91, 0, 1.073, 0.109, 1.673, oak, 0.014);
    for (const side of [-1, 1]) {
      const x = k * 1.567 + side * 0.527;
      top.rod('timber', [x, -0.88, 0.8], [x, -0.194, 0.8], 0.071, oak, 10);
      for (const y of [-0.842, -0.282]) top.ring('brass', x, y, 0.8, 0.073, 0.014, gilt, true);
    }
  }
}

// The map cabinet has a real recess for the field return. There is no
// stationary front plate behind the animated drawer when it is pulled.
export function mapCabinet(root: T.Group, art: Atelier, f: Frame) {
  f.box('timber', 0, 0.56, -0.49, 3.2, 1.12, 0.12, smoke);
  for (const y of [0.059, 1.061]) {
    f.box('timber', 0, y, 0, 3.28, 0.118, 1.21, oak, 0.013);
    f.box('brass', 0, y, 0, 3.284, 0.013, 1.218, gilt);
  }
  for (const x of [-1.55, 0.581, 1.55]) {
    f.box('timber', x, 0.56, 0.03, 0.089, 0.896, 1.097, walnut);
    f.box('brass', x, 0.56, 0.582, 0.025, 0.89, 0.017, gold);
  }
  for (const x of [-1.165, -0.483, 0.199]) {
    f.box('timber', x, 0.56, 0.054, 0.668, 0.869, 1, oak, 0.012);
    f.box('timber', x, 0.56, 0.558, 0.545, 0.756, 0.045, walnut, 0.007);
    f.box('brass', x, 0.56, 0.586, 0.125, 0.125, 0.025, gilt, 0.002, Math.PI / 4);
    f.rod('dark', [x, 0.567, 0.593], [x, 0.567, 0.601], 0.021);
    f.box('dark', x, 0.546, 0.601, 0.021, 0.046, 0.003);
    for (const y of [0.255, 0.866]) f.box('iron', x - 0.254, y, 0.583, 0.147, 0.033, 0.027, pale);
  }
  const cx = 1.08;
  for (const y of [0.267, 0.852]) {
    f.box('timber', cx, y, 0.042, 0.87, 0.273, 1.019, oak, 0.007);
    f.box('timber', cx, y, 0.556, 0.755, 0.193, 0.046, walnut);
    f.box('brass', cx, y, 0.581, 0.24, 0.076, 0.013, gilt);
    f.box('dark', cx, y, 0.589, 0.212, 0.053, 0.013);
  }
  f.box('timber', cx, 0.413, 0, 0.89, 0.027, 1.133, smoke);
  const moving = new T.Group(), board = new Batch();
  moving.name = 'Map drawer';
  const d = new Frame(board, ...f.at(cx, 0.56, 0.69));
  d.box('timber', 0, -0.022, -0.018, 0.861, 0.193, 0.098, oak, 0.016);
  d.box('timber', 0, -0.018, 0.034, 0.796, 0.148, 0.029, walnut, 0.004);
  for (const x of [-0.319, 0.319]) {
    d.box('brass', x, -0.018, 0.053, 0.078, 0.078, 0.011, gilt, 0, Math.PI / 4);
    d.rod('iron', [x, -0.018, 0.054], [x, -0.018, 0.061], 0.014);
  }
  d.box('brass', 0, -0.01, 0.053, 0.293, 0.093, 0.031, gilt, 0.006);
  d.rod('brass', [0, 0.009, 0.063], [0, 0.009, 0.191], 0.031, gilt, 12, 0.78);
  d.ring('brass', 0, -0.051, 0.177, 0.071, 0.014, gilt);
  d.box('timber', 0, -0.102, -0.403, 0.846, 0.031, 0.734, oak);
  d.box('timber', 0, -0.005, -0.755, 0.845, 0.219, 0.041, walnut);
  for (const x of [-0.403, 0.403]) d.box('timber', x, -0.01, -0.398, 0.038, 0.201, 0.722, oak);
  board.bake(art.kit, moving);
  root.add(moving);
  bundle(new Frame(f.b, ...f.at(0.873, 1.12, -0.124), half + 0.114));
  art.shadow(root, f.at(0.869, 1.124, -0.124), 1.054, 0.64);
  folio(new Frame(f.b, ...f.at(0.06, 1.12, 0.036), -0.282), 0x794035);
}
