import type { Group } from 'three';

import type { Batch } from '../scene/kit';
import { Atelier, Frame, gold, half, oak, pale, stone, walnut } from './craft';
import { drape } from './masonry';
import { sheet, stamp } from './paper';
import type { Chamber } from './plan';

function insignia() {
  const c = sheet(512, 512);
  const gold = '#e0b474';
  const bronze = c.createRadialGradient(148, 112, 15, 256, 256, 276);
  bronze.addColorStop(0, '#426064');
  bronze.addColorStop(0.69, '#193039');
  bronze.addColorStop(1, '#13191c');
  c.fillStyle = bronze;
  c.beginPath(); c.arc(256, 256, 253, 0, 2 * Math.PI); c.fill();
  c.strokeStyle = gold;
  for (const r of [207, 212, 231, 246]) {
    c.lineWidth = r === 231 ? 6 : 2;
    c.beginPath(); c.arc(256, 256, r, 0, 2 * Math.PI); c.stroke();
  }
  stamp(c, 256, 262, 356, gold);
  c.translate(256, 256);
  for (let i = 0; i < 64; i++) {
    c.rotate(Math.PI / 32);
    c.beginPath(); c.moveTo(0, 218); c.lineTo(0, i % 4 ? 225 : 239); c.stroke();
  }
  return c;
}

export function roundel(art: Atelier, root: Group, f: Frame, y: number, diameter: number) {
  const face = art.print('college', insignia);
  face.alphaTest = 0.55;
  face.emissiveIntensity = 0.18;
  f.rod('timber', [0, y, 0], [0, y, 0.142], diameter * 0.5, walnut, 40);
  f.ring('brass', 0, y, 0.15, diameter * 0.496, Math.min(0.049, diameter * 0.031), gold);
  art.panel(root, face, f.at(0, y, 0.15), diameter, diameter, f.yaw);
}

// The sparring gym has a pitched roof and its own glass. Give the taller
// adjoining rooms a solid party wall of their own outside its window bays.
export function assemblyHall(art: Atelier, root: Group, b: Batch, r: Chamber) {
  const side = r.id === 'brief' ? 1 : -1;
  const h = r.height;
  const west = new Frame(b, side * 15.267, 0, 80, side * half);
  west.box('granite', 0, h / 2, 0, 24.02, h, 0.03, 0xd2cfca, 0, 0, 3.2);
  for (const y of [0.2, 0.52, 2.54, h - 0.72]) {
    west.box('stone', 0, y, 0.043, 24, y < 0.5 ? 0.4 : 0.14, 0.08, stone, 0, 0, 2.9);
  }
  for (let i = -2; i <= 2; i++) {
    const x = 5.94 * i;
    west.box('stone', x, h / 2, 0.061, 0.51, h, 0.11, pale, 0, 0, 1.46);
    if (i > -2) {
      const p = west.at(x - 2.97, h - 1.17, 0.13);
      drape(art, root, b, p, west.yaw, Math.min(7.12, h - 2.61), i + 1);
    }
  }

  // The rear windows are six bays wide. Keep the standards on the solid
  // piers between them, clear of the audience and the speaker.
  const rear = new Frame(b, side * 35, 0, 101.67, Math.PI);
  for (const y of [1.19, 6.97, 7.22, h - 0.51]) {
    rear.box('stone', 0, y, 0, 40, 0.17, 0.23, pale, 0, 0, 2.73);
    rear.box('brass', 0, y - 0.13, 0.09, 40, 0.037, 0.05, gold);
  }
  for (const [i, k] of [-2, -1, 1, 2].entries()) {
    const x = k * 40 / 6;
    rear.box('stone', x, h / 2, 0, 0.49, h, 0.26, stone, 0, 0, 1.5);
    drape(art, root, b, rear.at(x, h - 1.06, 0.25), rear.yaw, h - 3.55, i);
  }
  roundel(art, root, rear, 4.26, 2.18);

  // Tie the capitals to the roof, including the high Battle Brief rafters.
  for (const z of [76, 90]) {
    const cross = new Frame(b, 35 * side, 0, z);
    cross.box('timber', 0, 8.96, 0, 40, 0.58, 0.69, oak, 0, 0, 2.87);
    for (const k of [-1, 1]) cross.box('brass', 0, 8.84, 0.348 * k, 40, 0.042, 0.019, gold);
    for (const dx of [-7, 3, 13]) {
      const x = side * dx;
      cross.box('stone', x, 8.55, 0, 1.18, 0.16, 1.18, pale);
      if (h < 10) continue;
      cross.box('timber', x, (h + 9) / 2, 0, 0.45, h - 9, 0.5, walnut);
      for (const k of [-1, 1]) {
        cross.box('timber', x + k * 1.67, 10.46, 0, 0.32, 4.04, 0.43, oak, 0, -k * 0.92);
        cross.box('iron', x + k * 0.64, 8.97, 0, 0.15, 0.61, 0.72);
      }
    }
  }
}
