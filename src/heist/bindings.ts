import * as T from 'three';

import { random } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, smoke, walnut } from './craft';
import { sheet, stamp } from './paper';

const titles = [
  'Flight register', 'Mountain passes', 'Boundary stones', 'Accounts', 'Weather tables', 'Dispatches',
  'The river watch', 'Beacon lines', 'Northcut', 'Saddlery', 'Couriers', 'The lower vale',
  'Wing histories', 'Garrisons', 'Tactics', 'Winter patrols', 'Aerial charts', 'Letters',
  'The western road', 'Outposts', 'Field medicine', 'Fortifications', 'Scouting', 'The high passes'
];
const dyes = [0x76402b, 0x354b62, 0x34645a, 0x883736, 0x90522c, 0x505047];

function bindings() {
  const c = sheet(768, 1024), rng = random(1732);
  const volumes = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  for (const [i, title] of [...titles, ...volumes].entries()) {
    c.save();
    c.translate(i % 8 * 96, Math.floor(i / 8) * 256);
    const leather = c.createLinearGradient(0, 0, 96, 0);
    const tint = '#' + dyes[i % dyes.length].toString(16);
    leather.addColorStop(0, '#140f0e'); leather.addColorStop(0.13, tint);
    leather.addColorStop(0.78, tint); leather.addColorStop(1, '#211916');
    c.fillStyle = leather; c.fillRect(0, 0, 96, 256);
    c.fillStyle = '#1a100e72';
    c.fillRect(12, 47, 72, 134);
    c.strokeStyle = '#d8ad68'; c.lineWidth = 1.5; c.strokeRect(12, 47, 72, 134);
    for (const y of [12, 27, 183, 236]) {
      c.fillStyle = '#160b076b'; c.fillRect(1, y + 5, 94, 8);
      c.fillStyle = '#b88b4c'; c.fillRect(2, y + 3, 92, 5);
      c.fillStyle = '#e9bc77'; c.fillRect(3, y + 2, 90, 2);
    }
    stamp(c, 48, 214, 58, '#deb677');
    if (i >= titles.length) {
      c.strokeStyle = '#a9844c';
      for (const y of [69, 157]) {
        c.beginPath(); c.moveTo(25, y); c.lineTo(71, y); c.stroke();
      }
      c.font = 'bold 26px Georgia';
      c.fillStyle = '#d0aa73'; c.textAlign = 'center'; c.fillText(title, 48, 122);
      c.restore();
      continue;
    }
    c.translate(48, 114);
    c.rotate(-Math.PI / 2);
    c.fillStyle = '#ddbc87'; c.font = 'bold 19px Georgia';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const lines = title.toUpperCase().split(' ');
    for (const [line, word] of lines.entries()) c.fillText(word, 0, (line - (lines.length - 1) * 0.5) * 20, 113);
    c.restore();
  }
  for (let i = 0; i < 28000; i++) {
    c.fillStyle = rng() < 0.5 ? '#0a040337' : '#f5d8a429';
    c.fillRect(rng() * 768, rng() * 768, rng() * 5, 1.8);
  }
  return c;
}

// Use the same atlas and a single surface per shelf unit. Narrow bindings,
// gold lettering and ribs stay legible up close without three bars per book.
export function archive(root: T.Group, art: Atelier, f: Frame, w: number, d: number, h: number, personal: boolean) {
  const rng = random(2857 + Math.round(17 * f.x + 3 * f.z));
  const p: number[] = [], uv: number[] = [], indices: number[] = [];
  const count = Math.ceil(w / 1.74), pitch = (w - 0.119) / count;
  const rows = Math.floor(h / 0.47), rise = (h - 0.15) / rows;
  const both = d >= 1.2;
  const face = (x: number, right: number, y: number, z: number, height: number, index: number) => {
    const n = p.length / 3;
    p.push(...f.at(x, y, z), ...f.at(right, y, z), ...f.at(right, y + height, z), ...f.at(x, y + height, z));
    const u = index % 8 / 8, v = 1 - Math.floor(index / 8) / 4;
    uv.push(u, v - 0.25, u + 0.125, v - 0.25, u + 0.125, v, u, v);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  f.box('timber', 0, h / 2, both ? 0 : -d * 0.409, w, h, 0.12, smoke);
  for (let i = 0; i <= count; i++) {
    const x = (i - count / 2) * pitch;
    f.box('timber', x, h / 2, 0, 0.119, h, d + 0.036, oak);
    f.box('brass', x, h / 2, d / 2 + 0.025, 0.018, h, 0.02, gold);
    if (both) f.box('brass', x, h / 2, -d / 2 - 0.025, 0.018, h, 0.02, gold);
    for (const y of [0.16, h - 0.19]) {
      f.box('timber', x, y, d / 2, 0.163, 0.111, 0.103, walnut);
      f.box('brass', x, y, d / 2 + 0.053, 0.058, 0.058, 0.019, gold, 0, Math.PI / 4);
    }
  }
  for (const y of [0.064, h - 0.058]) {
    f.box('timber', 0, y, 0, w + 0.145, 0.119, d + 0.112, oak, 0.016);
    f.box('brass', 0, y, 0, w + 0.154, 0.016, d + 0.12, gold);
  }
  for (let j = 0; j < rows; j++) {
    const y = 0.124 + j * rise;
    if (j) f.box('timber', 0, y - 0.036, 0, w, 0.072, d, walnut);
    for (let bay = 0; bay < count; bay++) {
      let x = (bay - count / 2) * pitch + 0.066;
      const end = x + pitch - 0.132;
      let section = Math.floor(rng() * titles.length), volume = 0;
      while (end - x >= 0.065) {
        const width = Math.min(end - x, (personal ? 0.072 : 0.117) + rng() * 0.08);
        const height = (rise - 0.087) * (0.697 + 0.303 * rng());
        const z = d / 2 - 0.027 - 0.086 * rng();
        const index = rng() < 0.37 ? titles.length + volume++ % 8 : section;
        const right = x + width;
        const back = both ? -z : z - 0.336;
        f.box('timber', x + width / 2, y + height / 2, (z + back) / 2, width, height, z - back - 0.006,
          dyes[index % dyes.length]);
        if (personal) f.box('leaf', x + width / 2, y + height - 0.004, z - 0.17, width * 0.81, 0.009, 0.31, 0x897454);
        face(x, right, y, z, height, index);
        if (both) face(right, x, y, back, height, (section + 11) % titles.length);
        section = (section + 7) % titles.length;
        x = right + 0.004 + (rng() < 0.034 ? 0.16 : 0);
      }
    }
  }
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  surface.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  const pages = art.print('bindings', bindings);
  pages.emissiveIntensity = 0.029;
  pages.roughness = 0.68;
  const mesh = new T.Mesh(surface, pages);
  mesh.name = 'Bound volumes';
  mesh.receiveShadow = true;
  root.add(mesh);

  if (w < 11) return;
  const side = Math.sign(-43 - f.x);
  const end = new Frame(f.b, ...f.at(side * Math.sign(f.c) * (w / 2 + 0.008), 0, 0), side * half);
  const row = (f.z - 21) / 8;
  const subject = (side > 0 ? ['History', 'Tactics', 'Flight', 'Maps'] : ['Records', 'Returns', 'Accounts', 'Rolls'])[row];
  end.box('timber', 0, 1.722, 0.015, 1.022, 0.354, 0.039, oak, 0.009);
  art.sign(root, end, subject, 1.722, 0.039, 0.904);
  for (const k of [-1, 1]) end.box('brass', k * 0.479, 1.9, 0, 0.017, 3.497, 0.019, gold);
}
