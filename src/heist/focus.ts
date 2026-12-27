import type { Point } from '../sim/course';
import { dossier, files, pins, podium, table, warMap } from './intelligence';
import { head, pointAlong, visibleToPlayer } from './motion';
import { coords } from './movement';
import { byDoor, chamber, doors, floorY, spot, type Opening } from './plan';
import { angle, distance, heading, latch, limit, openFloor, relative, trace } from './space';
import { intel, type Aim } from './squad';
import type { Operation } from './state';

export type Target = Aim & {
  kind: 'file' | 'table' | 'door' | 'pin' | 'chart' | 'podium';
  id: string;
  label: string;
  hint?: string;
  cost: number;
};

export function solution(s: Operation, o: Opening) {
  const d = s.leaves[o.id];
  if (d.frozen > 0) return 'Ice in the latch · ' + Math.ceil(d.frozen) + ' s';
  if (d.released) return !d.muted ? 'Ease the door open with {peek} to avoid the alarm' :
    Math.abs(d.open) < 0.02 ? '{peek}  Open a crack' : '';
  const key = s.items.includes('key') || s.items.includes('requisition');
  switch (o.lock) {
    case 'key': return key ? 'Unlock with the lamp key' : 'Find a lamp key or signal Sawyer';
    case 'seal': return s.items.includes('decree') || s.items.includes('wax') ? 'Show the seal · Ease open with {peek}' : 'Use a seal, signal Sawyer or try the side offices';
    case 'heat': return 'Bleed the valve in the watch mess or signal Ridoc';
    case 'bolt': return 'Slide the spiral bolt or use Sawyer';
    case 'ward': return chamber(s.player.x, s.player.z)?.id === 'office' ? 'Release from inside' : 'Unweave the ward · Nadine can help';
    default: return '';
  }
}

function doorAim(o: Opening, s: Operation) {
  const d = s.leaves[o.id];
  const handle = latch(o, d.open);
  const open = Math.abs(d.open);
  const along = open > 0.68 ? 0.79 : 0.37;
  return {
    x: o.x + (handle.x - o.x) * along, z: o.z + (handle.z - o.z) * along, y: handle.y
  };
}

export function target(s: Operation, far = false): Target | undefined {
  const p = s.player;
  const eye = head(p);
  const room = chamber(p.x, p.z)!;
  let best: Target | undefined;
  function check(candidate: Omit<Target, 'cost'>, reach: number, tolerance: number, factor = 1) {
    const at = candidate.point;
    const d = distance(p, at);
    const useRange = far ? Math.max(reach, 17) : reach;
    if (d > useRange) return;
    const off = Math.abs(angle(heading(p, at) - p.yaw));
    const pitch = Math.abs(Math.atan2(at.y - eye.y, Math.max(0.13, d)) - p.pitch);
    const broad = Math.max(0.67, 1.49 - d);
    if (off > tolerance * (far && d > reach ? Math.max(0.11, 1.21 / d) : 1 + broad * 0.31) ||
      pitch > (far && d > reach ? 0.25 : 1.36)) return;
    const cost = (0.44 * d / reach + off + pitch * (far ? 0.84 : 0.52)) * factor;
    if (best && best.cost < cost || !visibleToPlayer(p, at, s.leaves, useRange, candidate.door)) return;
    best = { ...candidate, cost };
  }
  if (room.id === 'muster') {
    const planning = { x: limit(p.x, -1.81, 1.81), y: table.y, z: limit(p.z, 98.04, 99.96) };
    check({ kind: 'table', id: 'table', point: planning, label: s.plan.set ? 'Review the plan' : 'Gather around the plan' }, 2.8, 1.46);
  }
  if (room.id === 'brief') {
    check({ kind: 'podium', id: 'podium', point: podium, label: 'Report to leadership',
      hint: s.prizes.length ? 'Choose your squad’s submission' : 'Find something of strategic value first' }, 2.7, 1.73);
  }
  if (room.id === 'office' && !s.carrying) {
    for (const [i, point] of pins.entries()) {
      if (s.engaged.includes(i)) continue;
      check({ kind: 'pin', point, id: 'pin' + i, pin: i, label: 'Lift the ' + (i ? 'right' : 'left') + ' pin',
        hint: s.trace.length < 3 ? 'Trace the roads on the chart before removing it' : 'Lift both fastenings to free the chart' }, 1.57, 0.99, 0.66);
    }
    const ready = s.engaged.length >= 2 && s.trace.length >= 3;
    check({ kind: 'chart', id: 'chart', point: warMap, map: true,
      label: ready ? 'Roll the military map' : 'Examine the military map',
      hint: ready ? 'Bring a squad member to the wall to support the frame' : '' }, 4.86, 0.96, 1.1);
  }
  for (const file of files) {
    if (Math.abs(file.x - p.x) > (far ? 18 : 6) || Math.abs(file.z - p.z) > (far ? 18 : 6)) continue;
    if (file.id === 'field' && s.drawer < 0.84 || file.id === 'drawer' && s.drawerOpen && !s.items.includes('field')) continue;
    const used = s.items.includes(file.id);
    if (used && file.id !== 'shutters' && (file.kind === 'object' || file.kind === 'mechanism' || file.submit || file.kind === 'decoy')) continue;
    const drawer = file.id === 'drawer';
    const verb = file.id === 'shutters' ? 'Set the patrol lamps' : drawer ? s.drawerOpen ? 'Close the drawer' : 'Open the drawer' : file.id === 'pump' ? 'Turn the steam valve' :
      file.kind === 'tip' ? file.name : (file.kind === 'decoy' ? 'Ring · ' : used ? 'Read · ' : 'Inspect · ') + file.name;
    check({ kind: 'file', point: file, id: file.id, label: verb, file: file.id,
      hint: file.kind === 'decoy' ? 'The sound will draw the watch' : undefined }, file.kind === 'tip' ? 4.71 : 1.89, 0.94);
  }
  for (const o of doors) {
    if (Math.abs(o.x - p.x) > (far ? 19 : 5) || Math.abs(o.z - p.z) > (far ? 19 : 5)) continue;
    const d = s.leaves[o.id];
    const action = !d.released ? 'Unlock' : Math.abs(d.goal) < 0.19 ? 'Open' : 'Close';
    const door = { kind: 'door' as const, door: o.id, id: o.id, label: action + ' · ' + o.name, hint: solution(s, o) };
    check({ ...door, point: doorAim(o, s) }, 2.22, 1.26);
    check({ ...door, point: latch(o, d.open) }, 1.85, 1.3);
  }
  return best;
}

export function aim(s: Operation): Aim {
  const p = s.player;
  const object = target(s, true);
  // A loose document can be signalled across a room even though the player
  // cannot reach it. The stricter distant aim and sight tests still apply.
  if (object && (object.cost < 1.69 || object.file && distance(p, object.point) <= intel.Rhiannon.reach &&
    ['paper', 'object'].includes(dossier[object.file].kind))) return object;
  let rank = 0.28, chosen: Aim | undefined;
  for (const c of [...s.mates, ...s.guards]) {
    const d = distance(p, c);
    if (d > 22) continue;
    const point = relative(c, c.yaw, 0, 0, 1.36);
    const score = Math.abs(angle(heading(p, c) - p.yaw)) + Math.abs(Math.atan2(point.y - head(p).y, d) - p.pitch) * 0.54;
    if (score > rank + 0.24 / (d + 0.2) || !visibleToPlayer(p, point, s.leaves, 22)) continue;
    chosen = 'role' in c ? { point, name: c.name } : { guard: c.name, point };
    rank = score;
  }
  if (chosen) return chosen;
  if (object && distance(object.point, p) < 3.2) return object;
  let mark = coords(p);
  const eye = head(p);
  for (let i = 1; i <= 76; i++) {
    const sample = pointAlong(p, i * 0.25);
    if (trace(eye, sample, s.leaves, 0.06) < 0.992 || !chamber(sample.x, sample.z)) break;
    if (openFloor(sample.x, sample.z, s.leaves, 0.41)) mark = spot(sample.x, sample.z);
    if (sample.y < floorY(sample.x, sample.z) + 0.17) break;
  }
  return { point: mark };
}

export const targetName = (a: Aim) => a.name ?? a.guard ?? (a.door ? byDoor[a.door].name : a.file ? dossier[a.file].name :
  a.pin != null ? (a.pin ? 'Right pin' : 'Left pin') : a.map ? 'Military map' : chamber(a.point.x, a.point.z)?.name ?? 'Your mark');
