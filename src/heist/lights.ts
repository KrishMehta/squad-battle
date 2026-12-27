import { chamber, chambers, floorY } from './plan';
import type { Point } from '../sim/course';
import type { Player } from './motion';
import { limit } from './space';

export type Lamp = Point & { power: number; kind: 'wick' | 'fire' | 'orb' | 'window' | 'hall'; room: string };
export const lamps: Lamp[] = [];
function lamp(x: number, z: number, h: number, kind: Lamp['kind'], power: number) {
  const room = chamber(x, z)!;
  lamps.push({ x, y: floorY(x, z, room) + h, z, power, kind, room: room.id });
}
for (const r of chambers) {
  if (r.room === 'stairs') {
    for (const k of [-1, 1]) lamp(r.id === 'spiral' ? -46.2 : (r.x0 + r.x1) / 2 + k * 1.94,
      (r.z0 + r.z1) / 2 + k * 5.6, 3.35, 'hall', 27);
  }
}
for (const k of [-1, 1]) {
  lamp(k * 1.38, 99.2, 2.47, 'orb', 3.3);
  lamp(k * 5.6, 103, 3.98, 'hall', 59);
  lamp(k * 4.5, -6.5, 1.86, 'fire', 64);
  lamp(k * 3.95, -107.6, 1.69, 'fire', 14);
  lamp(k * 2.11, 68.91, 3.34, 'fire', 32);
  lamp(k * 2.11, 91.07, 3.34, 'fire', 32);
  for (const x of [11, 34, 49]) {
    lamp(x * k, 60.4, 4.2, 'hall', 59);
    lamp(x * k, -37.2, 4, 'hall', 40);
    lamp(x * k, -100.4, 3.76, 'hall', 47);
  }
  for (const z of [4, 23, 46]) lamp(22.9 * k, z, 3.62, 'hall', 44);
  for (const z of [0, 25, 41]) {
    lamp(44 * k, z, 3.66, 'hall', 48);
    lamp(31 * k, z + 5, 3.63, 'hall', 39);
  }
  for (const z of [75, 88, 96]) lamp(k * 34, z, 4.6, 'hall', 88);
  for (const x of [29, 47]) {
    lamp(k * x, -56, 3.71, 'hall', 40);
    lamp(k * x, -112, 4.42, 'hall', 46);
  }
  lamp(k * 14, -120, 3.93, 'hall', 43);
  lamp(k * 5.4, -125.6, 4.6, 'window', 13);
}
for (const z of [-49, -64]) lamp(0, z, 4.6, 'hall', 57);
lamp(0, 60.4, 4.2, 'hall', 46);
lamp(56.2, 10.48, 3.65, 'hall', 33);
lamp(0, -37.6, 4, 'hall', 35);
lamp(0, -99.6, 4.2, 'hall', 54);
lamp(1.55, -120.3, 1.62, 'wick', 4.1);
lamp(5.9, -111.63, 1.35, 'wick', 3.5);
lamp(-1.8, 99.9, 1.27, 'wick', 3.4);
lamp(1.8, 99.9, 1.27, 'wick', 3.4);
lamp(31.435, -3.345, 1.51, 'wick', 3.42);

export function exposure(p: Player, extinguished: number[]) {
  if (p.flame) return 1;
  const r = chamber(p.x, p.z)!;
  let light = r.id === 'court' ? 0.34 : 0.084;
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    if (l.room !== r.id || extinguished.includes(i)) continue;
    const d = (l.x - p.x) ** 2 + (l.z - p.z) ** 2 + (l.y - p.y - 1.15) ** 2;
    light += 0.89 * Math.max(0, 1 - d / (l.power * 0.78 + 6)) ** 2;
  }
  return limit(light);
}
