import { random } from '../scene/kit';
import { rose, stamp, vellum, type Pen } from './paper';
import { chamber, chambers, openings, rooms, spot } from './plan';
import { openFloor, type Leaves } from './space';
import type { Way } from './squad';

const ink = '#452c1c';
const seal = '#802f1e';
export const inbound = '#104865', outbound = '#80500d';
export const mapX = (x: number) => 700 + 7 * x;
export const mapY = (z: number) => 530 + 2.86 * z;
export const stairX: Record<Way, number> = { West: -44, Centre: 0, East: 44 };

export function routeKey(u: number, v: number) {
  if (u * 1400 < 1158 || u * 1400 > 1322) return;
  const y = v * 920;
  if (y >= 225 && y < 380) return 'entry';
  if (y >= 380 && y < 532) return 'exit';
}

export function mapPoint(u: number, v: number) {
  const x = (u * 1400 - 700) / 7, z = (v * 920 - 530) / 2.86;
  if (chamber(x, z)) return { x, z };
}

// Artwork can cover a desk or a pillar. Keep a touch order on the intended
// floor and within the same chamber when finding space beside the mark.
export function rallyPoint(x: number, z: number, leaves: Leaves) {
  const room = chamber(x, z);
  if (!room) return;
  if (openFloor(x, z, leaves)) return spot(x, z);
  for (let i = 1; i <= 8; i++) {
    for (let j = 0; j < 16; j++) {
      const dx = x + 0.42 * i * Math.sin(j * Math.PI / 8);
      const dz = z + 0.42 * i * Math.cos(j * Math.PI / 8);
      if (chamber(dx, dz) === room && openFloor(dx, dz, leaves)) return spot(dx, dz);
    }
  }
}

function rule(c: Pen, x: number, y: number, width: number, shade = ink) {
  c.fillStyle = shade;
  c.fillRect(x - width / 2, y - 0.8, width, 1.6);
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(x + sign * (width / 2 + 3), y);
    c.rotate(Math.PI / 4);
    c.fillRect(-2.9, -2.9, 5.8, 5.8);
    c.restore();
  }
}

function peaks(c: Pen) {
  // Hand-ruled ridgelines in the margins. Leave the central title clear.
  const rng = random(748);
  c.save();
  for (const side of [-1, 1]) {
    c.save();
    c.translate(700, 0);
    c.scale(side, 1);
    for (const [x, y, w] of [[372, 72, 96], [268, 95, 79], [429, 98, 71], [330, 51, 78]]) {
      c.lineWidth = 1.6;
      const h = 137 - y;
      const ridge = new Path2D();
      ridge.moveTo(x - w, 137);
      for (let i = -18; i <= 18; i++) {
        const a = i / 18;
        const lift = h * (1 - Math.abs(a)) * (1 + 0.09 * rng());
        const v = 137 - lift;
        ridge.lineTo(x + w * a, v);
        if (a <= 0) continue;
        c.strokeStyle = '#63351b42';
        c.beginPath();
        c.moveTo(x + w * a, v + 3);
        c.lineTo(x + w * a + lift * 0.51, v + lift * (0.41 + 0.56 * rng()));
        c.stroke();
      }
      c.strokeStyle = '#442c1ca1';
      c.stroke(ridge);
    }
    c.restore();
  }
  c.restore();
}

function margins(c: Pen) {
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const x of [60, 1340]) for (const y of [60, 860]) {
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI / 4);
    for (const d of [8, 15, 20]) {
      c.strokeStyle = d === 15 ? seal : ink;
      c.lineWidth = d === 15 ? 3.2 : 1.25;
      c.strokeRect(-d, -d, d * 2, d * 2);
    }
    c.fillStyle = ink;
    c.fillRect(-4, -4, 8, 8);
    c.restore();
  }
  for (let x = 103; x <= 1297; x += 14) {
    const h = x % 70 === 33 ? 7 : 4;
    c.fillStyle = '#5537268a';
    c.fillRect(x, 34, 1.4, h);
    c.fillRect(x, 886 - h, 1.4, h);
  }
  peaks(c);
  rule(c, 700, 140, 974);
  c.fillStyle = ink;
  c.font = 'bold 42px "Cinzel Variable", Georgia';
  c.fillText('B A S G I A T H', 700, 80, 386);
  c.font = 'italic 29px "Crimson Pro Variable", Georgia';
  c.fillText('The command levels', 700, 114);
  stamp(c, 150, 119, 125);
  c.textBaseline = 'alphabetic';
  rose(c, 1243, 140, 69);
  c.textBaseline = 'middle';
  for (const [n, label, y] of [['III', 'Command', 217], ['II', 'Offices', 359], ['I', 'Quadrant', 599]] as const) {
    c.fillStyle = seal;
    c.font = 'bold 36px Georgia';
    c.fillText(n, 162, y - 15);
    rule(c, 162, y + 8, 141, seal);
    c.fillStyle = ink;
    c.font = 'italic 30px "Crimson Pro Variable", Georgia';
    c.fillText(label, 162, y + 30, 179);
  }
  // Survey ticks and the sheer drop beside the outside wall.
  for (const side of [-1, 1]) {
    const x = side < 0 ? 250 : 1150;
    c.fillStyle = '#52352191';
    c.fillRect(x, 170, 1.75, 641);
    for (let z = -125; z <= 95; z += 5) {
      const line = z % 25 === 0;
      c.fillRect(x, mapY(z), -side * (line ? 16 : 6), line ? 2 : 1);
    }
    const offset = 700 + side * 356;
    c.font = '600 25px "Cinzel Variable", Georgia';
    c.fillStyle = ink;
    c.fillText(side < 0 ? 'West' : 'East', offset, 846);
    rule(c, offset, 823, 158);
  }
  c.restore();
}

const labels: Record<string, string> = {
  muster: 'Flame', gym: 'Mats', lecture: 'Tactics', brief: 'Battle Brief', court: 'Court', guard: 'Officers',
  records: 'Registry', dispatch: 'Dispatch', gallery: 'Command gallery', aides: 'Aides', office: 'General',
  signal: 'Signals', armoury: 'Stores', watch: 'Watch', lamps: 'Lamps', library: 'Stacks', walk: 'Covered walk', academic: 'Arcade'
};

function masonry(c: Pen) {
  for (const r of chambers) {
    const x = mapX(r.x0), y = mapY(r.z0), w = 7 * (r.x1 - r.x0), h = 2.86 * (r.z1 - r.z0);
    const stair = r.room === 'stairs';
    c.fillStyle = stair ? '#573c2021' : r.base > 9 ? '#94322343' : r.base ? '#98662745' :
      r.id === 'court' ? '#41522543' : '#81553416';
    c.fillRect(x, y, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 4.3;
    c.strokeRect(x, y, w, h);
    c.strokeStyle = '#764d3088';
    c.lineWidth = 1.4;
    c.strokeRect(x + 5, y + 5, w - 10, h - 10);
    if (stair) {
      if (r.id === 'spiral') {
        const cx = mapX(-39), cy = mapY(-83);
        c.save();
        c.translate(cx, cy); c.scale(1.85, 0.94);
        for (const radius of [8, 26]) {
          c.beginPath(); c.arc(0, 0, radius, Math.PI / 2, 1.5 * Math.PI); c.stroke();
        }
        for (let j = -8; j < 9; j++) {
          const a = j * Math.PI / 16;
          c.beginPath(); c.moveTo(-8 * Math.cos(a), 8 * Math.sin(a));
          c.lineTo(-26 * Math.cos(a), 26 * Math.sin(a)); c.stroke();
        }
        c.restore();
      } else {
        c.fillStyle = '#71411fd1';
        for (let yy = y + 9; yy < y + h - 7; yy += 5.53) c.fillRect(x + 6, yy, w - 12, 1.56);
      }
      continue;
    }
    c.save();
    c.beginPath();
    c.rect(x + 5, y + 5, w - 10, h - 10);
    c.clip();
    c.lineWidth = 1.2; c.strokeStyle = '#72482745';
    const hatch = r.room === 'corridor' ? 9 : 15;
    for (let u = 0; u < w + hatch; u += 6) {
      for (const side of [-1, 1]) {
        const v = side < 0 ? y : y + h;
        c.beginPath(); c.moveTo(x + u, v); c.lineTo(x + u - 8, v - side * hatch); c.stroke();
      }
    }
    if (r.room === 'corridor') {
      for (const side of [-1, 1]) {
        c.fillStyle = '#604125ab';
        for (let u = x + 31; u < x + w - 15; u += 49) {
          c.fillRect(u - 3, (side < 0 ? y + 4 : y + h - 10), 6, 6);
        }
      }
    }
    c.restore();
  }
  for (const g of openings) {
    c.save();
    c.translate(mapX(g.x), mapY(g.z));
    if (g.side) c.rotate(Math.PI / 2);
    const width = g.side ? 16 : 7 * g.width;
    c.fillStyle = '#e7ca98';
    c.fillRect(-width / 2, -6, width, 12);
    if (g.door) {
      c.strokeStyle = '#50260cc9'; c.lineWidth = 1.7;
      c.beginPath(); c.arc(-width / 2, 0, width, -Math.PI / 2, 0);
      c.moveTo(-width / 2, 0); c.lineTo(-width / 2, -width);
      c.stroke();
    }
    c.restore();
  }
}

function details(c: Pen) {
  c.save();
  c.strokeStyle = '#653f2170';
  c.lineWidth = 1.34;
  // Stepped rows of seats, book presses, bunks and the exercise yard.
  for (const x of [mapX(-35), mapX(35)]) {
    for (let j = 0; j < 6; j++) {
      c.beginPath(); c.ellipse(x, 744, 62 + 11 * j, 27 + 4 * j, 0, 0.15, Math.PI - 0.15); c.stroke();
    }
  }
  for (const id of ['library', 'armoury', 'records', 'dispatch']) {
    const r = rooms[id];
    const x = mapX(r.x0), w = 7 * (r.x1 - r.x0), y = mapY(r.z0), h = 2.86 * (r.z1 - r.z0);
    for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
      const u = (side < 0 ? x + 13 : x + w - 19) + 13 * j * -side;
      c.strokeRect(u, y + 17, 6, h - 34);
      for (let k = y + 24; k < y + h - 17; k += 9) {
        c.fillStyle = '#653f2170';
        c.fillRect(u, k, 6, 1.3);
      }
    }
  }
  const cx = mapX(0), cy = mapY(22);
  c.translate(cx, cy);
  c.beginPath();
  c.rect(-173, -82, 346, 164);
  c.clip();
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = side * 109, y = end * 47;
      c.strokeRect(x - 45, y - 17, 90, 34);
      c.beginPath(); c.moveTo(x - 45, y - 17); c.lineTo(x + 45, y + 17);
      c.moveTo(x - 45, y + 17); c.lineTo(x + 45, y - 17); c.stroke();
      c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.stroke();
    }
  }
  for (const d of [42, 47]) {
    c.beginPath(); c.arc(0, 0, d, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
}

export function lockMark(c: Pen, x: number, y: number) {
  c.save();
  c.fillStyle = seal; c.strokeStyle = seal;
  c.lineWidth = 3.6;
  c.beginPath(); c.arc(x, y - 3, 4, Math.PI, 2 * Math.PI); c.stroke();
  c.fillRect(x - 7, y - 4, 14, 12);
  c.fillStyle = '#ffefc2'; c.fillRect(x - 1, y - 1, 2, 5);
  c.restore();
}

export function floorPlan() {
  const c = vellum(1400, 920, 869);
  margins(c);
  masonry(c);
  details(c);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const r of chambers) {
    if (!labels[r.id]) continue;
    const x = mapX((r.x0 + r.x1) / 2), y = mapY((r.z0 + r.z1) / 2);
    c.font = '600 29px "Crimson Pro Variable", Georgia';
    c.fillStyle = r.id === 'office' ? seal : ink;
    c.shadowColor = '#f3daae';
    c.shadowBlur = 4;
    if (r.id === 'muster') c.fillText(labels[r.id], x - 62, y + 1, 67);
    else c.fillText(labels[r.id], x, y + 1, 7 * (r.x1 - r.x0) - 18);
    c.shadowBlur = 0;
  }
  return c;
}

function direction(c: Pen, x: number, y: number, away: boolean) {
  c.save();
  c.translate(x, y);
  if (away) c.rotate(Math.PI);
  c.fillStyle = away ? outbound : inbound;
  c.strokeStyle = '#f8e2bd';
  c.lineWidth = 2;
  const pennant = new Path2D('M0 -24 L16 -2 L6 -6 L6 19 L0 13 L-6 19 L-6 -6 L-16 -2 Z');
  c.fill(pennant); c.stroke(pennant);
  c.restore();
}

export function annotate(c: Pen, entry: Way, exit: Way, locks: Leaves) {
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const o of openings) {
    if (o.door && (!locks[o.id].released || locks[o.id].frozen > 0)) lockMark(c, mapX(o.x), mapY(o.z));
  }
  for (const away of [false, true]) {
    const way = away ? exit : entry;
    const side = away ? 1 : -1;
    const colour = away ? outbound : inbound;
    const stairs = stairX[way];
    const cx = 1240, y = away ? 457 : 304;
    direction(c, cx, y - 44, away);
    c.font = 'italic 28px "Crimson Pro Variable", Georgia';
    c.fillStyle = ink;
    c.fillText(away ? 'Way out' : 'Way in', cx, y);
    rule(c, cx, y + 20, 123, colour);
    c.font = '700 28px "Cinzel Variable", Georgia';
    c.fillStyle = colour;
    c.fillText(way, cx, y + 46);
    for (const z of [-21, -83]) {
      const x = z === -21 ? stairs : stairs < 0 ? -41 : stairs > 0 ? 40 : 0;
      direction(c, mapX(x) + (entry === exit ? 12 * side : 0), mapY(z), away);
    }
  }
  lockMark(c, 1240, 553);
  c.font = 'italic 25px "Crimson Pro Variable", Georgia';
  c.fillStyle = ink;
  c.fillText('Locked', 1240, 584);
  c.restore();
}
