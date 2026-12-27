import type { Room as Acoustic } from '../audio/types';
import { gymObstacles } from '../mats/floor';
import type { Point } from '../sim/course';

export type PlanPoint = { x: number; z: number };
export type Material = 'stone' | 'wood' | 'gravel' | 'grass' | 'carpet' | 'metal' | 'mat';
export type Zone = 'public' | 'restricted' | 'private';
export interface Chamber {
  id: string;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  base: number;
  height: number;
  room: Acoustic;
  surface: Material;
  zone: Zone;
}
export const chambers: Chamber[] = [];

function room(id: string, name: string, x0: number, z0: number, x1: number, z1: number, base: number,
  acoustic: Acoustic, surface: Material = 'stone', height = 6.8, zone: Zone = base ? 'restricted' : 'public') {
  const hall = { id, name, x0, z0, x1, z1, base, height, room: acoustic, surface, zone };
  chambers.push(hall);
  return hall;
}

// South to north. The two sets of staircases each climb six metres.
export const muster = room('muster', 'Flame Section', -15, 92, 15, 110, 0, 'hall', 'wood', 7.2);
room('gym', 'Sparring gym', -15, 68, 15, 92, 0, 'gym', 'wood', 13);
room('brief', 'Battle Brief', 15, 68, 55, 102, 0, 'hall', 'stone', 12);
room('lecture', 'Tactics lecture hall', -55, 68, -15, 102, 0, 'hall', 'wood', 9.4);
room('academic', 'Academic arcade', -60, 54, 60, 68, 0, 'corridor', 'stone', 7.4);
room('court', 'Central courtyard', -26, -10, 26, 54, 0, 'court', 'gravel', 13);
room('library', 'Scribe stacks', -60, 16, -26, 54, 0, 'hall', 'wood', 8.4);
room('lamps', 'Lamplighters’ passage', -60, -10, -26, 16, 0, 'corridor', 'stone');
room('armoury', 'Quartermaster’s stores', 26, 16, 60, 54, 0, 'hall', 'stone', 8.4);
room('watch', 'Watch mess', 26, -10, 60, 16, 0, 'hall', 'wood');
room('west', 'West staircase', -49, -32, -39, -10, 0, 'stairs');
room('grand', 'Grand staircase', -6, -32, 6, -10, 0, 'stairs');
room('east', 'Service stair', 39, -32, 49, -10, 0, 'stairs', 'wood');
room('walk', 'Covered walk', -56, -44, 56, -32, 6, 'corridor', 'stone', 7.6);
room('records', 'Registry of seals', -56, -72, -19, -44, 6, 'hall', 'wood', 7);
room('guard', 'Officers’ passage', -19, -72, 19, -44, 6, 'corridor', 'stone');
room('dispatch', 'Dispatch office', 19, -72, 56, -44, 6, 'office', 'wood', 7);
room('spiral', 'The west spiral', -51, -94, -31, -72, 6, 'stairs', 'stone', 9);
room('honour', 'Stair of honours', -4, -94, 4, -72, 6, 'stairs', 'stone', 7);
room('servants', 'Bell stair', 35, -94, 45, -72, 6, 'stairs', 'wood', 6.3);
room('gallery', 'Command gallery', -54, -106, 54, -94, 12, 'corridor', 'stone', 7, 'private');
room('aides', 'Aides’ quarters', -54, -128, -20, -106, 12, 'office', 'wood', 6.5, 'private');
room('lobby', 'Private waiting room', -20, -128, -9, -106, 12, 'office', 'carpet', 6.5, 'private');
room('office', 'General Sorrengail’s office', -9, -128, 9, -106, 12, 'office', 'wood', 8.3, 'private');
room('cloak', 'Robing room', 9, -128, 20, -106, 12, 'office', 'wood', 6.4, 'private');
room('signal', 'Signal tower', 20, -128, 54, -106, 12, 'hall', 'stone', 8.9, 'private');

export const rooms = Object.fromEntries(chambers.map(r => [r.id, r]));
export const ceiling = (r: Chamber) => r.base + r.height + (r.room === 'stairs' ? 6 : 0);
export const inside = (x: number, z: number, r: Chamber) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export function chamber(x: number, z: number) {
  for (const r of chambers) if (inside(x, z, r)) return r;
}

export const turnX = -40, turnZ = -83;
export function floorY(x: number, z: number, r = chamber(x, z)) {
  if (!r) return -100;
  if (r.id === 'spiral') return r.base + 6 * Math.atan2(Math.max(0, turnX - x), z - turnZ) / Math.PI;
  if (r.room === 'stairs') return r.base + 6 * Math.max(0, Math.min(1, (r.z1 - z - 2) / 18));
  if (r.id === 'gym' && Math.abs(x) <= 5 && Math.abs(z - 80) <= 5) return 0.048;
  return r.base;
}

export function spot(x: number, z: number, lift = 0): Point {
  return { x, z, y: floorY(x, z) + lift };
}

export type Catch = 'key' | 'ward' | 'heat' | 'seal' | 'bolt';
export type Opening = Point & {
  id: string; name: string; side: boolean; width: number; door: boolean; lock?: Catch; alarm: boolean;
};
export const openings: Opening[] = [];
function arch(id: string, x: number, z: number, width: number, side = false, name = '', lock?: Catch, alarm = false) {
  openings.push({ ...spot(x, z), id, side, width, name, door: !!name, lock, alarm });
}

arch('start', 0, 92, 3.6);
arch('gym', 0, 68, 3.6);
arch('westClass', -15, 97, 2.6, true);
arch('eastClass', 15, 97, 2.6, true);
arch('brief', 34, 68, 4.2);
arch('lecture', -36, 68, 4.2);
arch('court', 0, 54, 6);
arch('archWest', -19, 54, 3.8);
arch('archEast', 19, 54, 3.8);
arch('library', -44, 54, 2.25, false, 'Scribe stacks');
arch('armoury', 44, 54, 2.25, false, 'Stores');
arch('garden', -26, 35, 2.4, true, 'Garden door');
arch('drill', 26, 35, 3.6, true);
arch('scribe', -44, 16, 3.8);
arch('watch', 44, 16, 4.2);
arch('stone', -26, 4, 3.2, true);
arch('kitchen', 26, 4, 2.2, true, 'Mess door');
arch('west', -44, -10, 2.1, false, 'Lamplighters’ gate', 'key');
arch('grand', 0, -10, 5.4);
arch('east', 44, -10, 2.5, false, 'Steam latch', 'heat');
arch('walkW', -44, -32, 4);
arch('walk', 0, -32, 5.6);
arch('walkE', 44, -32, 4);
arch('records', -40, -44, 2.1, false, 'Registry');
arch('guard', 0, -44, 2.45, false, 'Officers’ gate', 'seal', true);
arch('dispatch', 40, -44, 2.1, false, 'Dispatch');
arch('clerks', -19, -59, 2.1, true, 'Clerks’ door');
arch('post', 19, -59, 2.1, true, 'Post room');
arch('spiral', -38, -72, 2.1, false, 'Spiral gate', 'bolt');
arch('honour', 0, -72, 3.6);
arch('servants', 40, -72, 2.2, false, 'Bell stair', 'key');
arch('tower', -38, -94, 2.5);
arch('hall', 0, -94, 4.5);
arch('bells', 40, -94, 2.3);
arch('aides', -38, -106, 2.3, false, 'Aides’ quarters');
arch('lobby', -20, -116, 2.1, true, 'Waiting room', 'key');
arch('office', 0, -106, 2.35, false, 'General’s door', 'ward', true);
arch('private', -9, -119, 1.95, true, 'Private entrance', 'ward');
arch('cloak', 9, -110, 2, true, 'Robing room', 'ward');
arch('passage', 20, -114, 2.15, true, 'Bell pull', 'heat');
arch('signal', 38, -106, 2.25, false, 'Signal tower');
export const doors = openings.filter(o => o.door);
export const byDoor = Object.fromEntries(openings.map(o => [o.id, o]));

export interface Block extends Point {
  w: number;
  d: number;
  h: number;
}
export type Wall = Block & { side: boolean; outside: boolean; owner: Chamber; other?: Chamber };
export const walls: Wall[] = [];
export const blocks: Block[] = [];

// Split the shared edges at every junction and lintel. Build one collision
// volume per span so both the mason and the pathfinder see the same openings.
for (const side of [false, true]) {
  const intervals = (r: Chamber) => side ? [r.z0, r.z1] : [r.x0, r.x1];
  const boundaries = (r: Chamber) => side ? [r.x0, r.x1] : [r.z0, r.z1];
  for (const line of new Set(chambers.flatMap(boundaries))) {
    const touching = chambers.filter(r => boundaries(r).includes(line));
    const holes = openings.filter(o => o.side === side && (side ? o.x : o.z) === line);
    const points = [...new Set([...touching.flatMap(intervals),
      ...holes.flatMap(o => [(side ? o.z : o.x) - o.width / 2, (side ? o.z : o.x) + o.width / 2])])].sort((a, b) => a - b);
    for (let i = 1; i < points.length; i++) {
      const at = (points[i - 1] + points[i]) / 2, length = points[i] - points[i - 1];
      const [owner, other] = touching.filter(r => {
        const [a, b] = intervals(r);
        return at >= a && at <= b;
      });
      if (!owner || holes.some(o => Math.abs(at - (side ? o.z : o.x)) < o.width / 2)) continue;
      const x = side ? line : at, z = side ? at : line;
      const y = Math.min(owner.base, other?.base ?? Infinity);
      const wall = { x, y, z, w: side ? 0.46 : length, d: side ? length : 0.46,
        h: Math.max(ceiling(owner), other ? ceiling(other) : 0) - y, side, outside: !other, owner, other };
      walls.push(wall);
      blocks.push(wall);
    }
  }
}
for (const o of openings) {
  blocks.push({ x: o.x, z: o.z, w: o.side ? 0.4 : o.width, d: o.side ? o.width : 0.4,
    y: o.y + (o.door ? 2.94 : 4.2), h: 8 });
}
for (const b of gymObstacles) blocks.push({ ...b, z: b.z + 80, y: 0 });

export type Furnishing = 'pillar' | 'bookcase' | 'table' | 'desk' | 'cabinet' | 'crate' | 'bench' | 'plan'
  | 'rack' | 'brazier' | 'well' | 'screen' | 'lectern' | 'bed' | 'tree' | 'dais' | 'plinth' | 'rail' | 'core';
export type Prop = Block & { kind: Furnishing; turn: number; hall: Chamber };
export const props: Prop[] = [];
export function furnish(kind: Furnishing, x: number, z: number, w: number, d: number, h: number, turn = 0) {
  const hall = chamber(x, z)!;
  const prop = { ...spot(x, z), kind, w, d, h, turn, hall };
  props.push(prop);
  blocks.push(prop);
  return prop;
}

furnish('plan', 0, 99, 4.2, 2.55, 0.89);
for (const side of [-1, 1]) {
  for (const z of [95, 101, 107]) furnish('pillar', side * 9, z, 1.1, 1.1, 6.8);
  furnish('rack', side * 6, 109, 4.4, 0.7, 2.3);
  furnish('bench', side * 11, 103, 4.6, 0.9, 0.61);
  for (let x = 5; x < 60; x += 10) {
    for (const z of [56, 66]) furnish('pillar', side * x, z, 0.88, 0.88, 7.2);
    if (x !== 35 && x !== 45) furnish('bench', side * x, 64.9, 4.8, 0.78, 0.66);
    for (const z of [-34, -42]) furnish('pillar', side * x, z, 0.98, 0.98, 7.4);
    if (x < 50) furnish('pillar', side * x, -104, 0.92, 0.92, 6.9);
  }
  for (const z of [-6, 3, 12, 21, 30, 39, 48]) {
    furnish('pillar', side * 20.5, z, 1.2, 1.2, 8);
    if (z === 12 || z === 39) furnish('crate', side * 17, z, 2.2, 2.35, 1.42);
  }
  for (const z of [7, 24, 42]) {
    furnish('tree', side * 12.3, z, 4.8, 5, 1.2);
    furnish('bench', side * 8, z, 1, 3.3, 0.76, 1);
  }
  furnish('brazier', side * 4.5, -6.5, 1.35, 1.35, 1.65);
  for (const x of [13, 31, 48]) {
    furnish('screen', side * x, -39.9, 1.1, 4.1, 2.5, 1);
    furnish('cabinet', side * x, -95.4, 6, 1.15, 1.58, 2);
  }
  for (const z of [-50, -57, -65]) {
    furnish('pillar', side * 4.8, z, 1.35, 1.35, 6.8);
    furnish('screen', side * 10.4, z + 1.3, 0.92, 5.5, 2.62, 1);
    furnish('crate', side * 14.2, z - 1, 2.1, 1.8, 1.35);
  }
  for (const z of [-110, -122]) {
    furnish('pillar', side * 30, z, 1, 1, 6.5);
    furnish('pillar', side * 46, z, 1, 1, 6.5);
  }
  for (const x of [28, 38, 48]) {
    for (const z of [76, 90]) furnish('pillar', side * x, z, 1, 1, 9);
  }
  for (const z of [81, 85, 89, 93]) {
    for (const x of [26, 43]) furnish('bench', side * x, z, 9.4, 1.14, 1.01);
  }
  furnish('lectern', side * 34, 74, 2.4, 1.2, 1.1);
}
furnish('well', 0, 22, 6.6, 6.6, 1.35);
for (const z of [21, 29, 37, 45]) {
  for (const x of [-52, -34]) furnish('bookcase', x, z, 12, 1.2, 3.8, z % 3 ? 2 : 0);
  for (const x of [33, 51]) furnish('rack', x, z, 8, 1.18, 2.3, 0);
}
for (const x of [-56, -32, 32, 56]) {
  for (const z of [11, -4]) furnish('table', x, z, 4.8, 2.3, 0.9);
}
furnish('desk', -33, 50, 4.6, 1.8, 0.98);
furnish('cabinet', 35, 50, 4.9, 1.2, 1.16);
furnish('table', 40, 27, 3.7, 1.9, 0.96);
furnish('crate', 42, 38, 2.4, 2.3, 1.55);
furnish('screen', -38, 7, 0.54, 9.5, 2.7, 1);
furnish('screen', 37, 7, 0.54, 8.8, 2.7, 1);
furnish('cabinet', 42, 1, 4, 1, 1.33);
furnish('desk', -51, 1, 4, 1.7, 0.94);
furnish('desk', -29, 76, 5, 1.6, 0.95);
furnish('desk', 45, 97, 5, 1.6, 0.95);
furnish('desk', -31, -52, 5, 1.8, 0.94);
furnish('desk', 31, -52, 5, 1.8, 0.94);
furnish('table', 0, -59, 5, 2.3, 1.03);
furnish('cabinet', -46, -58, 4.2, 1.2, 1.19);
for (const x of [-48, -37, -27, 27, 37, 47]) {
  furnish(x > 0 ? 'table' : 'bookcase', x, -63, 7, 1.4, x > 0 ? 0.92 : 3.6);
}
furnish('desk', 41, -68, 4.2, 1.85, 0.92);
furnish('desk', -37, -120, 5, 1.8, 0.98);
furnish('table', 37, -120, 5, 2.1, 0.94);
for (const x of [-50, -26]) for (const z of [-110, -123]) furnish('bed', x, z, 3.1, 2.2, 1.25);
for (const x of [-46, -36, -26, 26, 36, 46]) furnish(x < 0 ? 'cabinet' : 'rack', x, -127, 5.7, 1, 2.7);
furnish('bench', -16, -113, 4.3, 0.88, 0.72);
furnish('cabinet', -15, -124, 5.3, 1, 1.38);
furnish('rack', 14, -126, 7, 1.1, 2.2);
furnish('screen', 15, -118, 6.5, 0.5, 2.4);
furnish('table', 17, -110, 2.6, 1.6, 0.97);
furnish('desk', 0, -120, 4.5, 1.85, 0.97);
furnish('cabinet', -6.8, -113, 3.2, 1.1, 1.12);
furnish('bookcase', -8.07, -124, 0.96, 5.3, 3.8, 1);
furnish('bookcase', -8.07, -109.6, 0.96, 5.1, 3.8, 1);
furnish('bookcase', 8.07, -124, 0.96, 5.3, 3.8, -1);
// The timber behind the map protrudes beyond the stone wall.
blocks.push({ x: 8.65, y: 12.39, z: -116.81, w: 0.25, d: 5.02, h: 3.32 });
furnish('rack', -4.7, -106.8, 4.5, 0.67, 2.2, 2);
furnish('table', 4.8, -111, 3.1, 1.9, 0.9);
for (const side of [-1, 1]) {
  furnish('pillar', side * 5.85, -123.95, 0.7, 0.7, 8.3);
  furnish('brazier', side * 3.95, -107.6, 0.81, 0.81, 1.49);
}
// A semi-circular flight winds around a masonry drum. Two short landings
// let both doors open onto level ground.
furnish('core', -36, -83, 9, 8.7, 14.8);
for (let i = 0; i <= 20; i++) {
  const angle = i * Math.PI / 20;
  const x = turnX - 4.32 * Math.sin(angle), z = turnZ + 4.32 * Math.cos(angle);
  blocks.push({ x, z, y: 6, w: 1.23, d: 1.24, h: 15 });
}

export const rugs = [
  [-3.3, 3.3, 94, 106], [-3, 3, -104, -96], [-3.5, 3.5, -123, -108],
  [-51, -27, -55, -49], [26, 48, -56, -48], [31, 37, 70, 99],
  [-3.4, 3.4, -69, -46], [28, 48, -123, -118], [-49, -31, -123, -117]
];
export function surfaceAt(x: number, z: number): Material {
  if (rugs.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) return 'carpet';
  const r = chamber(x, z);
  if (r?.id === 'gym' && Math.abs(x) <= 5 && Math.abs(z - 80) < 5) return 'mat';
  if (r?.id === 'court' && (Math.abs(x) >= 19 || Math.abs(x) <= 4 || Math.abs(z - 22) <= 4)) return 'stone';
  return r?.surface ?? 'stone';
}

for (const x of [26, 34, 46]) furnish('bookcase', -x, -71.3, 6, 0.78, 3.1);
for (const z of [-55, -65]) {
  furnish('bookcase', -53.9, z, 1, 8, 3.8, 1);
  furnish('bookcase', 54, z, 1, 8, 3.1, -1);
}
