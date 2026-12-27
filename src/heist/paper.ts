import * as T from 'three';

import { blade, wing } from '../emblem';
import { random } from '../scene/kit';
import { chambers, openings } from './plan';

export type Pen = CanvasRenderingContext2D;
export function sheet(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}

export function texture(pen: Pen) {
  const map = new T.CanvasTexture(pen.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function stamp(c: Pen, x: number, y: number, width: number, ink = '#643019') {
  c.save();
  c.translate(x - width / 2, y - width * 0.27);
  c.scale(width / 220, width / 220);
  c.fillStyle = ink;
  c.fill(new Path2D(wing), 'evenodd');
  c.fill(new Path2D(blade), 'evenodd');
  c.translate(220, 0);
  c.scale(-1, 1);
  c.fill(new Path2D(wing), 'evenodd');
  c.restore();
}

export function vellum(w: number, h: number, seed: number) {
  const c = sheet(w, h), rand = random(seed);
  const ink = c.createImageData(w, h);
  for (let i = 0, n = 0; i < h; i++) {
    for (let j = 0; j < w; j++, n += 4) {
      const edge = Math.min(i, j, w - j, h - i);
      const fleck = 14 * (rand() - 0.5) + 2.1 * Math.sin(j * 0.05 + i * 0.85) + 1.8 * Math.cos(i * 0.97);
      const patina = 0.97 + 0.013 * Math.sin(i * 0.048) + 0.024 * Math.cos(j * 0.016 + 0.008 * i)
        - 0.29 * Math.exp(-edge * 0.036) - 0.052 * Math.sin(i * 0.013) * Math.sin(j * 0.008);
      ink.data[n] = 235 * patina + fleck;
      ink.data[n + 1] = 206 * patina + fleck;
      ink.data[n + 2] = 155 * patina + fleck;
      ink.data[n + 3] = 255;
    }
  }
  c.putImageData(ink, 0, 0);
  for (let i = 0; i < 95; i++) {
    const x = rand() * w, y = rand() * h, r = 3 + rand() * w * 0.09;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#6535090c');
    g.addColorStop(0.95, '#63340d05');
    g.addColorStop(1, '#48230d00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.strokeStyle = '#553923';
  for (const d of [22, 29, 34]) {
    c.lineWidth = d === 29 ? 3 : 1;
    c.strokeRect(d, d, w - 2 * d, h - 2 * d);
  }
  return c;
}

export function rose(c: Pen, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = '#432f23';
  c.lineWidth = 1.75;
  for (const s of [0.54, 0.62, 0.86]) {
    c.beginPath();
    c.arc(0, 0, r * s, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const h = i % 2 ? r * 0.46 : i % 4 ? r * 0.72 : r;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(r * 0.081 * side, -h * 0.29);
      c.lineTo(0, -h);
      c.closePath();
      c.fillStyle = side < 0 ? '#3c3430' : '#c19561';
      c.fill();
      c.stroke();
    }
    c.rotate(Math.PI / 8);
  }
  c.font = 'bold ' + Math.round(r * 0.26) + 'px Georgia';
  c.fillStyle = '#3e241d';
  c.textAlign = 'center';
  c.fillText('N', 0, -r * 1.07);
  c.restore();
}

export const posts = [
  ['Briar', 0.13, 0.64, 180], ['Moor', 0.2, 0.44, 82], ['Hart', 0.31, 0.27, 60],
  ['Rook', 0.425, 0.43, 140], ['Merrow', 0.55, 0.29, 90], ['Quarry', 0.685, 0.18, 65],
  ['Northcut', 0.84, 0.31, 18], ['Glass Ford', 0.73, 0.54, 12], ['Red Fell', 0.53, 0.65, 48],
  ['White Gate', 0.35, 0.77, 240], ['Banner', 0.64, 0.82, 96], ['Sparrow', 0.88, 0.72, 41]
] as const;

export function campaignMap() {
  const w = 2048, h = 1280;
  const c = vellum(w, h, 883);
  const rand = random(34);
  const line = (path: string, color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(path));
  };
  c.save();
  c.rect(39, 39, w - 78, h - 78);
  c.clip();
  c.strokeStyle = '#593d2527';
  c.lineWidth = 1.5;
  for (let x = 0; x < w; x += 96) c.strokeRect(49 + x, 36, 0.1, h);
  for (let y = 0; y < h; y += 96) c.strokeRect(29, 47 + y, w, 0.1);
  for (const [cx, cy, dx, dy] of [[320, 640, 883, 620], [1140, 10, 340, 980], [1998, 430, -230, 740],
    [540, 32, -400, 744], [136, 840, 80, 710]]) {
    for (let j = 0; j < 182; j++) {
      const t = rand();
      const x = cx + dx * t + 180 * Math.sin(5 * t) + (rand() - 0.5) * 164;
      const y = cy + dy * t + 53 * Math.sin(t * 8) + (rand() - 0.5) * 204;
      const r = 9 + rand() * 31;
      c.beginPath();
      c.moveTo(x - r, y + r * 0.66);
      c.lineTo(x - 0.29 * r, y - 0.37 * r);
      c.lineTo(x, y - r * 0.69);
      c.lineTo(x + r * 0.33, y + 0.01 * r);
      c.lineTo(x + r * 0.52, y - r * 0.11);
      c.lineTo(x + r * 1.05, y + r * 0.8);
      c.fillStyle = '#d3b887ce';
      c.fill();
      c.strokeStyle = '#49352994';
      c.lineWidth = 1.9;
      c.stroke();
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.moveTo(x - k * r * 0.08, y - r * (0.55 - k * 0.14));
        c.lineTo(x - r * (0.35 + k * 0.075), y + r * (0.19 + k * 0.09));
        c.stroke();
      }
    }
  }
  // Surveyors' tree symbols are grouped along the foothills, leaving
  // enough open paper for independent annotations and troop numbers.
  for (const [x, y, width, height] of [[575,420,120,53], [610,782,137,65], [1064,603,138,117],
    [1741,1098,149,62], [1837,740,85,43], [1666,162,97,38], [1093,953,84,33]]) {
    for (let i = 0; i < 189; i++) {
      const a = rand() * 6.284, d = Math.sqrt(rand());
      const u = x + Math.cos(a) * d * width, v = y + Math.sin(a) * d * height;
      const k = 4 + rand() * 5;
      c.beginPath();
      c.moveTo(u, v - k);
      c.lineTo(u + k * 0.54, v + k * 0.38);
      c.lineTo(u - k * 0.54, v + k * 0.38);
      c.closePath();
      c.fillStyle = '#777844a8';
      c.fill();
      c.strokeStyle = '#37432993';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = '#50492a';
      c.fillRect(u - 0.7, v + k * 0.4, 1.4, 3);
    }
  }
  for (const [name, x, y, tilt] of [['The  Green  March', 428, 337, -0.16], ['Vale of Ash', 965, 486, 0.1],
    ['Salt Road', 1660, 1010, 0.27], ['Old Ridge', 142, 707, -0.92]] as const) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.font = 'italic 28px Georgia';
    c.fillStyle = '#493122bc';
    c.fillText(name, 0, 0);
    c.restore();
  }
  const river = 'M1100 0 Q1260 83 1210 187 C1040 328 1470 270 1390 554 S1750 799 1641 981 Q1477 1188 1740 1300';
  line(river, '#39484a', 18);
  line(river, '#779497', 13);
  line(river, '#a5b4a0', 4);
  line('M2040 352 Q1534 396 1400 488 M912 1226 Q1400 1181 1520 796', '#577a7e', 6);
  c.setLineDash([15, 8]);
  for (const [a, b] of [[0, 1], [0, 9], [1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [5, 6], [6, 7], [7, 11],
    [7, 8], [8, 9], [8, 10], [3, 8], [10, 11], [4, 7]]) {
    const [, ax, ay] = posts[a], [, bx, by] = posts[b];
    const x = ax * w, y = ay * h, u = bx * w, v = by * h;
    c.beginPath(); c.moveTo(x, y);
    c.bezierCurveTo(x + (u - x) * 0.64, y + 106 * rand(), u - 48, v - 142 * rand(), u, v);
    c.strokeStyle = b === 7 || a === 7 ? '#972b18' : '#463527';
    c.lineWidth = b === 7 || a === 7 ? 7 : 4;
    c.stroke();
  }
  c.setLineDash([]);
  c.textAlign = 'center';
  for (const [name, fx, fy, number] of posts) {
    const x = fx * w, y = fy * h;
    c.fillStyle = number < 20 ? '#87230c' : '#302518';
    c.fillRect(x - 13, y - 8, 26, 19);
    for (let i = -1; i <= 1; i++) c.fillRect(x + i * 10 - 3.5, y - 17, 7, 10);
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, 24, 0, Math.PI * 2); c.stroke();
    c.font = 'bold 34px Georgia';
    c.strokeStyle = '#e2c894';
    c.lineWidth = 7;
    c.strokeText(name, x, y + 61);
    c.fillText(name, x, y + 61);
    c.font = 'bold 25px Georgia';
    c.strokeText(String(number), x + 49, y - 23);
    c.fillText(String(number), x + 49, y - 23);
  }
  for (const [x, y] of [[1465, 550], [1572, 608], [1658, 510], [731, 701], [392, 425], [1406, 666]]) {
    for (const sign of [-1, 1]) line('M' + (x - sign * 13) + ' ' + (y - 18) + 'l' + (sign * 26) + ' 36', '#91200f', 8);
  }
  c.strokeStyle = '#942616';
  c.lineWidth = 4;
  c.beginPath(); c.ellipse(1524, 647, 183, 160, -0.65, 0, 6.28); c.stroke();
  c.font = 'italic 33px Georgia';
  c.fillStyle = '#7a150b';
  c.fillText('Last night', 1806, 615);
  c.restore();
  c.fillStyle = '#dfc698';
  c.fillRect(50, 48, 669, 173);
  c.strokeStyle = '#5e3929';
  c.strokeRect(58, 57, 654, 157);
  stamp(c, 137, 126, 126);
  c.fillStyle = '#35251a';
  c.font = 'bold 51px Georgia';
  c.fillText('NAVARRE', 237, 126);
  c.font = '26px Georgia';
  c.fillText('Field dispositions  /  Last 30 days', 237, 173);
  c.fillStyle = '#832316';
  c.fillText('SECRET', 548, 122);
  rose(c, 1858, 177, 94);
  c.fillStyle = '#e7d1a9';
  c.fillRect(54, 1071, 447, 143);
  c.strokeRect(54, 1071, 447, 143);
  c.font = '26px Georgia';
  c.fillStyle = '#302516';
  c.fillText('Fort     Infantry on watch', 86, 1119);
  c.fillText('• • •     Provision route', 86, 1154);
  c.fillStyle = '#972b18';
  c.fillText('   ×       Confirmed skirmish', 86, 1189);
  return c;
}

export function floorPlan() {
  const w = 1400, h = 920;
  const c = vellum(w, h, 869);
  c.textAlign = 'center';
  c.fillStyle = '#322318';
  c.font = 'bold 36px Georgia';
  c.fillText('B A S G I A T H', 700, 88);
  c.font = '24px Georgia';
  c.fillText('The command levels', 700, 118);
  stamp(c, 146, 127, 115);
  rose(c, 1240, 126, 61);
  c.translate(700, 530);
  c.scale(7, 2.86);
  for (const r of chambers) {
    c.fillStyle = r.base > 9 ? '#73251849' : r.base ? '#79502344' : r.id === 'court' ? '#41522545' : '#70492e12';
    c.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    c.strokeStyle = '#3a241d';
    c.lineWidth = 0.53;
    c.strokeRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    if (r.room === 'stairs') {
      for (let z = r.z0 + 2; z < r.z1; z += 1.8) c.strokeRect(r.x0 + 0.5, z, r.x1 - r.x0 - 1, 0.16);
    }
    const name: Record<string, string> = {
      muster: 'Flame', gym: 'Mats', lecture: 'Tactics', brief: 'Battle Brief', court: 'Court', guard: 'Officers',
      records: 'Registry', dispatch: 'Dispatch', gallery: 'Command gallery', aides: 'Aides', office: 'General',
      signal: 'Signals', armoury: 'Stores', watch: 'Watch', lamps: 'Lamps', library: 'Stacks', walk: 'Walk', academic: 'Arcade'
    };
    if (!name[r.id]) continue;
    c.save();
    c.translate((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
    c.scale(1 / 7, 1 / 2.86);
    c.font = 'bold 22px Georgia';
    c.fillStyle = r.id === 'office' ? '#89250e' : '#402e22';
    c.fillText(name[r.id], 0, 7);
    c.restore();
  }
  for (const o of openings) {
    c.fillStyle = o.lock ? '#802615' : '#e0bd8d';
    c.fillRect(o.x - (o.side ? 0.8 : o.width / 2), o.z - (o.side ? 2.5 : 1.1), o.side ? 1.6 : o.width, o.side ? 5 : 2.2);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#553326';
  c.font = 'italic 23px Georgia';
  for (const [label, y] of [['III    Command', 217], ['II    Administration', 352], ['I    Quadrant', 590]] as const) c.fillText(label, 164, y);
  return c;
}

export function dispatch(title: string, from: string, contents: string, seal = true) {
  const c = vellum(774, 1000, title.length);
  stamp(c, 387, 111, 149);
  c.fillStyle = '#552e1a';
  c.font = 'bold 23px Georgia';
  c.textAlign = 'center';
  c.fillText('B A S G I A T H     •     N A V A R R E', 387, 205);
  c.font = 'bold 41px Georgia';
  c.fillText(title, 387, 284, 642);
  c.fillRect(107, 312, 560, 2);
  c.font = 'italic 35px Georgia';
  c.textAlign = 'left';
  c.fillStyle = '#2c1b18';
  let line = '', y = 398;
  for (const word of contents.split(' ')) {
    if (c.measureText(line + word).width > 592) {
      c.fillText(line, 90, y);
      y += 51;
      line = '';
    }
    line += word + ' ';
  }
  c.fillText(line, 90, y);
  c.font = 'italic 30px Georgia';
  c.fillText(from, 94, 889, 413);
  if (seal) {
    c.fillStyle = '#951b0d';
    c.beginPath(); c.arc(614, 837, 74, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ef905e';
    c.lineWidth = 3;
    c.beginPath(); c.arc(614, 837, 59, 0, Math.PI * 2); c.stroke();
    stamp(c, 614, 837, 94, '#de7c56');
  }
  return c;
}
