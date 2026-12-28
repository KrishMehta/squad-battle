import * as T from 'three';

import { Batch, random } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, pale, walnut } from './craft';
import { roundel } from './halls';
import { drape } from './masonry';
import { sheet } from './paper';

const gilt = 0xffe5b0;

// Each ring and its sliding arm share a transform. The track and the
// brocade corner straps belong to the frame when the chart is rolled up.
function clamp(root: T.Group, art: Atelier, f: Frame, sign: number) {
  const k = sign * 2.116;
  const track = new Frame(f.b, ...f.at(sign * 2.326, 1.62, 0.205), f.yaw);
  track.box('iron', 0, 0.116, 0, 0.142, 0.698, 0.074, pale, 0.019);
  for (const s of [-1, 1]) {
    track.box('brass', s * 0.054, 0.116, 0.031, 0.015, 0.676, 0.021);
    track.rod('brass', [0, s * 0.289 + 0.116, 0.027], [0, s * 0.289 + 0.116, 0.055], 0.025, gilt, 10);
  }
  const pin = new T.Group();
  pin.name = sign < 0 ? 'West pin' : 'East pin';
  const batch = new Batch(), arm = new Frame(batch, ...f.at(k, 1.62, 0.124), f.yaw);
  arm.box('brass', 0.106 * sign, 0.043, 0.124, 0.294, 0.073, 0.044, gilt, 0.009);
  arm.box('brass', 0, 0.043, 0.064, 0.115, 0.178, 0.11, gilt, 0.014);
  arm.rod('brass', [0, 0.043, 0.119], [0, 0.043, 0.17], 0.092, gilt, 18, 0.81);
  arm.rod('leaf', [0, 0.043, 0.168], [0, 0.043, 0.181], 0.063, 0x683031, 14);
  arm.ring('paint', 0, 0.043, 0.177, 0.069, 0.009, gilt);
  arm.box('paint', 0, 0.043, 0.182, 0.053, 0.053, 0.009, gilt, 0, Math.PI / 4);
  arm.rod('brass', [0, 0.005, 0.063], [0, 0.005, 0.166], 0.019, gilt, 10);
  arm.ring('brass', 0, -0.072, 0.151, 0.079, 0.016, gilt);
  arm.ring('paint', 0, -0.072, 0.164, 0.079, 0.005, gilt);
  batch.bake(art.kit, pin);
  root.add(pin);
}

function commandFrame(root: T.Group, art: Atelier, b: Batch) {
  const f = new Frame(b, 8.64, 12, -116.81, -half);
  f.box('timber', 0, 2.05, 0.004, 4.918, 3.237, 0.155, walnut, 0, 0, 2.54);
  // The backing carries the maker's marks after the map leaves its frame.
  for (const x of [-1.96, -1.31, -0.65, 0, 0.65, 1.31, 1.96]) {
    f.box('timber', x, 2.05, 0.094, 0.644, 2.868, 0.025, oak, 0, 0, 2.69);
    for (const k of [-1, 1]) f.rod('iron', [x, 2.05 + k * 1.321, 0.101],
      [x, 2.05 + k * 1.321, 0.108], 0.018, pale);
  }
  const field = art.panel(root, art.globe, f.at(0, 2.05, 0.128), 4.5, 2.8125, f.yaw);
  field.name = 'Military map';
  art.globe.emissiveIntensity = 0.16;
  art.globe.side = T.FrontSide;
  for (const k of [-1, 1]) {
    for (const [inset, w, front] of [[0.016, 0.051, 0.163], [0.093, 0.114, 0.192],
      [0.154, 0.025, 0.202], [0.205, 0.084, 0.175]]) {
      const dx = 2.25 + inset, dy = 1.406 + inset;
      const metal = w < 0.07;
      const mat = metal ? 'brass' : 'timber', tint = metal ? gilt : oak;
      f.box(mat, k * dx, 2.05, 0.11, w, 2 * dy, (front - 0.11) * 2, tint, 0.009, 0, 1.96);
      f.box(mat, 0, 2.05 + k * dy, 0.109, 2 * dx + w, w, (front - 0.107) * 2, tint, 0.009, 0, 1.96);
    }
    for (const i of [-1, 1]) {
      const x = k * 2.361, y = 2.05 + i * 1.519;
      f.box('brass', x, y, 0.212, 0.31, 0.304, 0.041, gilt, 0.016);
      f.box('iron', x, y, 0.235, 0.178, 0.178, 0.028, pale, 0.004, Math.PI / 4);
      f.rod('brass', [x, y, 0.246], [x, y, 0.293], 0.067, gilt, 8, 0.5);
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        f.rod('brass', [x + u * 0.108, y + v * 0.108, 0.229],
          [x + u * 0.108, y + v * 0.108, 0.248], 0.013, gilt, 8);
      }
      const strap = new Frame(b, ...f.at(k * 2.156, 2.05 + i * 1.311, 0.15), f.yaw);
      strap.box('leaf', 0, 0, 0, 0.32, 0.073, 0.008, 0x73332d, 0, -k * i * Math.PI / 4);
      for (const n of [-1, 1]) {
        const start = 0.111 + n * 0.018, end = 0.111 - n * 0.018;
        strap.rod('paint', [-k * start, i * end, 0.005], [k * end, -i * start, 0.005], 0.0034, gilt);
      }
    }
    f.box('timber', 0, 2.05 + k * 1.694, 0.072, 5.192, 0.133, 0.314, oak, 0.018);
    f.box('brass', 0, 2.05 + k * 1.685, 0.231, 5.169, 0.021, 0.014, gilt);
    b.beam('timber', f.at(k * 1.28, 3.771, 0.101), f.at(0, 4.076, 0.101), 0.19, 0.172, 0.013, oak);
    f.rod('brass', [k * 1.18, 3.79, 0.208], [0, 4.069, 0.208], 0.023, gilt, 10);
    clamp(root, art, f, k);
  }
  roundel(art, root, new Frame(b, ...f.at(0, 0, 0.165), f.yaw), 3.875, 0.598);
}

function tracery() {
  const c = sheet(480, 900);
  const gold = '#ffcf7b', jewel = '#d49249', indigo = '#24599d';
  const circle = (x: number, y: number, r: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
    c.stroke();
  };
  c.strokeStyle = gold;
  c.lineWidth = 2.5;
  // Keep most of the window clear. The outer ribbon of glass and the
  // quatrefoil follow the radius and spring line of the metal tracery.
  for (const side of [-1, 1]) {
    const x = 240 + side * 212;
    c.fillStyle = indigo; c.fillRect(x - 10, 240, 20, 650);
    c.strokeRect(x - 10, 240, 20, 650);
    for (let i = 0; i < 8; i++) {
      const y = 277 + i * 81;
      c.fillStyle = i % 2 ? jewel : '#9d4942';
      c.beginPath(); c.moveTo(x, y - 23); c.lineTo(x + 12, y);
      c.lineTo(x, y + 23); c.lineTo(x - 12, y); c.closePath(); c.fill(); c.stroke();
    }
    circle(240 + side * 120, 238, 44, '#1f5d92b6');
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      circle(240 + side * 120 + Math.cos(a) * 23, 238 + Math.sin(a) * 23, 11, jewel);
    }
    circle(240 + side * 120, 238, 13, '#ffdb93');
  }
  for (const [r, w, tint] of [[212, 20, indigo], [202, 2.5, gold], [222, 2.5, gold]] as const) {
    c.lineWidth = w; c.strokeStyle = tint;
    c.beginPath(); c.arc(240, 240, r, Math.PI, 2 * Math.PI); c.stroke();
  }
  for (let i = 0; i < 15; i++) {
    const a = (i + 0.5) * Math.PI / 15;
    circle(240 + Math.cos(a) * 212, 240 - Math.sin(a) * 212, 7, i % 2 ? jewel : '#9d4942');
  }
  circle(240, 125, 83, '#205093c5');
  for (let i = 0; i < 4; i++) {
    const a = i * half;
    circle(240 + Math.cos(a) * 35, 125 - Math.sin(a) * 35, 34, '#7e362d');
    circle(240 + Math.cos(a) * 35, 125 - Math.sin(a) * 35, 19, jewel);
  }
  circle(240, 125, 18, '#ffe7ac');
  const rng = random(721);
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 30000; i++) {
    c.fillStyle = rng() < 0.5 ? '#fffbe80e' : '#02081123';
    const size = 2 + 5 * rng();
    c.fillRect(rng() * 480, rng() * 900, size, size * 1.3);
  }
  return c;
}

// Approximate light scattered between the actual mullions and their
// shadows. One transparent mesh holds depth-tested slices perpendicular
// to the hall. Fade close to the eye as the player crosses a slice.
function shafts(root: T.Group, low: boolean) {
  const p: number[] = [], colors: number[] = [], indices: number[] = [];
  const steps = low ? 7 : 12, w = 24, h = 8;
  const smooth = T.MathUtils.smoothstep;
  for (const center of [-6, 0, 6]) for (let i = 0; i < steps; i++) {
    const z = 0.437 + (i + 0.5) * 16.2 / steps;
    const start = p.length / 3;
    for (let j = 0; j <= h; j++) for (let k = 0; k <= w; k++) {
      const u = (k / w - 0.5) * 4.04, v = 0.62 + j / h * 6.9;
      const x = center + u - z * 6.94 / 36, y = v - z * 13.08 / 36;
      p.push(x, 12 + y, z - 128);
      const r = Math.hypot(u, Math.max(0, v - 5.51));
      const mask = (1 - smooth(r, 1.37, 2.02)) * smooth(v, 0.62, 1.34);
      const bar = 0.7 + 0.3 * smooth(Math.abs(u - Math.round(u / 0.84) * 0.84), 0, 0.22);
      const floor = smooth(y, 0.02, 0.75) * (1 - smooth(Math.abs(x), 8.12, 8.64));
      const distance = 1 - smooth(z, 0, 17);
      colors.push(mask * bar * floor * distance * 0.161 / steps);
      if (j === 0 || k === 0) continue;
      const n = start + j * (w + 1) + k;
      indices.push(n - w - 2, n - w - 1, n, n - w - 2, n, n - 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute('weight', new T.Float32BufferAttribute(colors, 1));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: `
      attribute float weight;
      varying float density;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        density = weight * smoothstep(.15, 2., -view.z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying float density;
      void main() { gl_FragColor = vec4(.245, .47, .92, density); }`
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Moonlit dust';
  root.add(mesh);
}

export function studyWall(root: T.Group, b: Batch, art: Atelier, low: boolean) {
  shafts(root, low);
  commandFrame(root, art, b);
  const panes = art.print('window', tracery);
  panes.emissive.setHex(0xe5eeff);
  panes.emissiveIntensity = 0.237;
  panes.transparent = true;
  panes.depthWrite = false;
  panes.alphaTest = 0.02;
  for (const x of [-6, 0, 6]) art.panel(root, panes, [x, 16.04, -128.054], 3.36, 6.3);
  for (const sign of [-1, 1]) {
    drape(art, root, b, [sign * 3, 19.49, -127.36], 0, 4.65, 3);
    drape(art, root, b, [sign * 3.95, 18.37, -106.71], Math.PI, 3.38, 3);
  }
}
