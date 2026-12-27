import type { Point } from '../sim/course';
import { blocks, chamber, doors, floorY, type Block, type Opening, type PlanPoint } from './plan';

export const distance = (a: PlanPoint, b: PlanPoint) => Math.hypot(b.x - a.x, b.z - a.z);
export const heading = (a: PlanPoint, b: PlanPoint) => Math.atan2(b.x - a.x, a.z - b.z);
export const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));
export const limit = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
export function relative(p: Point, yaw: number, forward: number, right = 0, up = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: p.x + c * right + s * forward, y: p.y + up, z: p.z + s * right - c * forward };
}

export type Leaf = {
  open: number; goal: number; released: boolean; muted: boolean; frozen: number; alarmed: boolean;
};
export type Leaves = Record<string, Leaf>;
export function shutDoors(): Leaves {
  return Object.fromEntries(doors.map(o => [o.id, {
    open: 0, goal: 0, released: !o.lock, muted: !o.alarm, frozen: 0, alarmed: false
  }]));
}

export function nextSwing(d: Leaf, dt: number) {
  const step = dt * (Math.abs(d.goal) === 0.16 ? 0.33 : d.goal ? 1.15 : 0.92);
  return d.open + limit(d.goal - d.open, -step, step);
}

export const hinge = (o: Opening) => ({
  x: o.x - (o.side ? 0 : o.width / 2),
  y: o.y,
  z: o.z - (o.side ? o.width / 2 : 0)
});
export const swing = (o: Opening, open: number) => (open - Number(o.side)) * Math.PI * 0.5;
export function latch(o: Opening, open: number) {
  const p = hinge(o), a = swing(o, open);
  return { x: p.x + (o.width - 0.22) * Math.cos(a), y: p.y + 1.12, z: p.z - (o.width - 0.22) * Math.sin(a) };
}
export function pushSide(p: PlanPoint, o: Opening) {
  return (o.side ? o.x - p.x : p.z - o.z) >= 0 ? 1 : -1;
}

export function againstDoor(x: number, z: number, o: Opening, open: number, radius: number) {
  if (Math.abs(o.x - x) > 4 + radius || Math.abs(o.z - z) > 4 + radius) return false;
  const p = hinge(o), a = swing(o, open), c = Math.cos(a), s = Math.sin(a);
  const u = (x - p.x) * c - (z - p.z) * s;
  const v = (x - p.x) * s + (z - p.z) * c;
  return Math.abs(v) < radius + 0.093 && u >= -radius && u <= o.width + radius;
}

const cells = new Map<number, Block[]>();
const bin = (x: number) => Math.floor(x / 4);
const key = (x: number, z: number) => x + z * 128;
for (const b of blocks) {
  for (let i = bin(b.x - b.w / 2 - 1); i <= bin(b.x + b.w / 2 + 1); i++) {
    for (let j = bin(b.z - b.d / 2 - 1); j <= bin(b.z + b.d / 2 + 1); j++) {
      const k = key(i, j);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push(b);
    }
  }
}
const empty: Block[] = [];
const nearby = (x: number, z: number) => cells.get(key(bin(x), bin(z))) ?? empty;

export function openFloor(x: number, z: number, leaves?: Leaves, radius = 0.31) {
  const r = chamber(x, z);
  if (!r) return false;
  const y = floorY(x, z, r);
  for (const b of nearby(x, z)) {
    if (b.y > y + 1.82 || b.y + b.h <= y + 0.08) continue;
    if (Math.abs(x - b.x) < b.w / 2 + radius && Math.abs(z - b.z) < b.d / 2 + radius) return false;
  }
  if (leaves) for (const o of doors) {
    if (againstDoor(x, z, o, leaves[o.id].open, radius)) return false;
  }
  return true;
}

// Swept substeps are shared by cadets, pursuers and the player. Resolve
// separately along walls to let diagonal movement slide along door frames.
export function slide(p: Point, dx: number, dz: number, leaves: Leaves, radius = 0.31) {
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15));
  dx /= count;
  dz /= count;
  for (let i = 0; i < count; i++) {
    if (dx && openFloor(p.x + dx, p.z, leaves, radius)) p.x += dx;
    if (dz && openFloor(p.x, p.z + dz, leaves, radius)) p.z += dz;
  }
  p.y = floorY(p.x, p.z);
}

// Parametric segment vs box. A missed segment returns one. Camera sweeps
// enlarge each volume by the size of the near plane.
function ray(x: number, y: number, z: number, dx: number, dy: number, dz: number,
  rx: number, ry: number, rz: number) {
  let lo = 0, hi = 1;
  if (Math.abs(dx) <= 1e-8) {
    if (Math.abs(x) > rx) return 1;
  } else {
    const t = -x / dx, r = rx / Math.abs(dx);
    lo = Math.max(lo, t - r);
    hi = Math.min(hi, t + r);
  }
  if (Math.abs(dz) <= 1e-8) {
    if (Math.abs(z) > rz) return 1;
  } else {
    const t = -z / dz, r = rz / Math.abs(dz);
    lo = Math.max(lo, t - r);
    hi = Math.min(hi, t + r);
  }
  if (hi < lo) return 1;
  if (Math.abs(dy) <= 1e-8) {
    if (Math.abs(y) > ry) return 1;
  } else {
    const t = -y / dy, r = ry / Math.abs(dy);
    lo = Math.max(lo, t - r);
    hi = Math.min(hi, t + r);
  }
  return lo <= hi ? lo : 1;
}

export function trace(a: Point, b: Point, leaves: Leaves, pad = 0, skip = '', ignore?: Block) {
  let nearest = 1;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 1.3);
  let last = -1e6;
  for (let i = 0; i <= count; i++) {
    const t = i / (count || 1);
    if (t > nearest + 0.2) break;
    const k = key(bin(a.x + dx * t), bin(a.z + dz * t));
    if (k === last) continue;
    last = k;
    for (const vol of cells.get(k) ?? empty) {
      if (vol === ignore) continue;
      nearest = Math.min(nearest, ray(a.x - vol.x, a.y - vol.y - vol.h / 2, a.z - vol.z,
        dx, dy, dz, vol.w / 2 + pad, vol.h / 2 + pad, vol.d / 2 + pad));
    }
  }
  for (const o of doors) {
    if (o.id === skip || Math.abs(o.x - a.x) > Math.abs(dx) + 4 || Math.abs(o.z - a.z) > Math.abs(dz) + 4) continue;
    const p = hinge(o), u = swing(o, leaves[o.id].open);
    const c = Math.cos(u), s = Math.sin(u), x = a.x - p.x, z = a.z - p.z;
    nearest = Math.min(nearest, ray(x * c - z * s - o.width / 2, a.y - o.y - 1.52, x * s + z * c,
      dx * c - dz * s, dy, dx * s + dz * c, o.width / 2 + pad, 1.52 + pad, 0.096 + pad));
  }
  return nearest;
}

// Sound bends through doorways. Count layers of masonry more heavily
// than timber or low furniture and preserve a little muffled transmission.
export function obstruction(a: Point, b: Point, leaves: Leaves) {
  if (trace(a, b, leaves) > 0.995) return 0;
  let transmission = 1;
  for (const vol of blocks) {
    if (Math.abs(a.x - vol.x) > Math.abs(b.x - a.x) + vol.w / 2) continue;
    if (ray(a.x - vol.x, a.y - vol.y - vol.h / 2, a.z - vol.z, b.x - a.x, b.y - a.y, b.z - a.z,
      vol.w / 2, vol.h / 2, vol.d / 2) < 1) transmission *= vol.h > 5 ? 0.18 : 0.78;
    if (transmission < 0.04) break;
  }
  return transmission > 0.99 ? 0.54 : 1 - transmission;
}
