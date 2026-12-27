import type { PlayCue } from '../audio/types';
import type { Point } from '../sim/course';
import type { Message } from './state';
import { Navigator, straight } from './navigation';
import { doors, spot, surfaceAt, type Opening, type PlanPoint } from './plan';
import { againstDoor, angle, distance, heading, hinge, limit, openFloor, pushSide, slide, swing, type Leaves } from './space';

export function mobile(x: number, z: number, yaw = 0) {
  return { ...spot(x, z), yaw, gait: 0, speed: 0, pace: 0, step: 0, retry: 0, stalled: 0, version: -1,
    path: [] as Point[], destination: spot(x, z), blocked: false, gesture: 0 };
}
export type Mobile = ReturnType<typeof mobile>;
export type Voice = (name: string, line: string, seconds?: number, spoken?: Message['spoken']) => void;
export interface Field {
  nav: Navigator;
  cue: PlayCue;
  say: Voice;
  noise(p: Point, radius: number, kind: string): void;
}
export const coords = (p: Point) => ({ x: p.x, y: p.y, z: p.z });
export const face = (a: Mobile, b: PlanPoint, dt: number, rate = 5.1) => {
  a.yaw = angle(a.yaw + limit(angle(heading(a, b) - a.yaw), -rate * dt, rate * dt));
};

export function stop(a: Mobile) {
  a.pace = a.speed = 0;
  a.path.length = 0;
  a.blocked = false;
  a.retry = 0;
}

function operate(o: Opening, a: Mobile, field: Field, officer: boolean) {
  const d = field.nav.leaves[o.id];
  if (Math.abs(d.goal) === 1) return;
  if (d.frozen > 0 || !d.released && !officer) return;
  d.goal = Math.sign(d.open) || pushSide(a, o);
  if (officer) {
    d.released = true;
    d.muted = true;
  }
  field.cue('door', o, 0.65);
}

// When two people meet at a doorway, an approaching guard or cadet must
// give the leaf room to swing. Never displace the player or cross a wall.
function obstructed(person: Point | Mobile, o: Opening, next: number, leaves: Leaves) {
  const canYield = 'path' in person;
  if (!againstDoor(person.x, person.z, o, next, canYield ? 0.29 : 0.31)) return false;
  if (!canYield) return true;
  const pivot = hinge(o), a = swing(o, next);
  const nx = Math.sin(a), nz = Math.cos(a);
  const x = person.x, z = person.z;
  const gap = (x - pivot.x) * nx + (z - pivot.z) * nz;
  const reach = (x - pivot.x) * nz - (z - pivot.z) * nx;
  // Step diagonally until clear of the face or free end, away from the hinge.
  const along = Math.min(0.42 - Math.abs(gap), o.width + 0.31 - reach);
  const shift = Math.sign(gap) * along;
  slide(person, nx * shift + nz * along, nz * shift - nx * along, leaves, 0.29);
  // A nearby column can block the latch side.
  if (againstDoor(person.x, person.z, o, next, 0.29)) {
    slide(person, nx * shift - nz * along, nz * shift + nx * along, leaves, 0.29);
  }
  person.gait += Math.PI * Math.hypot(person.x - x, person.z - z) / 0.63;
  return againstDoor(person.x, person.z, o, next, 0.29);
}

export function swingDoors(dt: number, leaves: Leaves, people: Point[]) {
  let dirty = false;
  for (const o of doors) {
    const d = leaves[o.id];
    if (d.frozen > 0) d.frozen = Math.max(0, d.frozen - dt);
    if (d.goal === d.open) continue;
    const step = dt * (Math.abs(d.goal) === 0.16 ? 0.33 : d.goal ? 1.15 : 0.92);
    const next = d.open + limit(d.goal - d.open, -step, step);
    const blocked = people.some(person => obstructed(person, o, next, leaves));
    if (blocked) continue;
    if (Math.round(d.open * 12) !== Math.round(next * 12)) dirty = true;
    d.open = Math.abs(next - d.goal) < 1e-6 ? d.goal : next;
  }
  return dirty;
}

// Choose the open shoulder of a narrow doorway when a player is standing
// in the path. Stop steering once the cadet has passed their shoulder.
function passPlayer(a: Mobile, leader: Point, goal: PlanPoint, leaves: Leaves) {
  if (distance(a, leader) > 2.13) return;
  for (const o of doors) {
    if (distance(o, leader) > 1.55 || distance(o, a) > 2.28 || Math.abs(leaves[o.id].open) < 0.88) continue;
    const along = o.side ? 'x' : 'z', across = o.side ? 'z' : 'x';
    const sign = Math.sign(goal[along] - leader[along]);
    const ahead = (leader[along] - a[along]) * sign;
    if (!sign || ahead < -0.49 || Math.abs(goal[along] - leader[along]) < 0.72) continue;
    const side = leader[across] - o[across] > 0.061 ? -1 : 1;
    const width = o.width / 2;
    // Leave room for the hinge and for shelves beside the frame.
    const mid = limit(leader[across] + side * 0.78, o[across] - width + 0.41, o[across] + width - 0.37);
    const offset = Math.abs(a[across] - mid) > 0.12 && ahead > 0.49 ? -0.52 : 0.83;
    const step = leader[along] + sign * offset;
    const point = o.side ? { x: step, z: mid } : { x: mid, z: step };
    if (openFloor(point.x, point.z, leaves, 0.29)) return point;
  }
}

// Use full pathfinding only when the direct line is interrupted. Replan
// slowly on a failed search and invalidate the route on a door change.
export function travel(a: Mobile, goal: PlanPoint, pace: number, dt: number, field: Field,
  options: { stopAt?: number; officer?: boolean; quiet?: boolean; guard?: boolean; leader?: Point } = {}) {
  const { nav, cue } = field;
  const d = distance(a, goal);
  if (d <= (options.stopAt ?? 0.33) && (d < 0.85 || straight(a, goal, nav.leaves, 0.13))) {
    stop(a);
    return true;
  }
  a.retry -= dt;
  const drift = distance(goal, a.destination);
  if (a.retry <= 0 && (!a.path.length || drift > 0.87 || a.stalled > 0.46 || a.version !== nav.version)) {
    a.version = nav.version;
    a.destination = spot(goal.x, goal.z);
    const line = d < 14 && openFloor(goal.x, goal.z, nav.leaves, 0.3) && straight(a, goal, nav.leaves, 0.3);
    a.path = line ? [a.destination] : nav.path(a, goal, options.officer ? true : 'unlocked');
    a.blocked = !a.path.length;
    a.retry = a.blocked ? 3.7 : (d > 24 ? 1.19 : 0.31);
    a.stalled = 0;
  } else if (a.version !== nav.version && a.blocked) a.retry = 0;
  while (a.path.length > 1 && distance(a, a.path[0]) < 0.19) a.path.shift();
  const next = a.path[0];
  if (!next || pace === 0) {
    a.speed = a.pace = 0;
    return false;
  }
  const aim = (options.leader && passPlayer(a, options.leader, goal, nav.leaves)) ?? next;
  const at = distance(a, aim);
  if (at < 0.082) {
    stop(a);
    return true;
  }
  face(a, aim, dt, pace > 3 ? 9 : 5.9);
  a.pace += (pace - a.pace) * (1 - Math.exp(-dt * 9));
  const delta = Math.min(at, a.pace * dt);
  const dx = (aim.x - a.x) / at, dz = (aim.z - a.z) / at;
  for (const o of doors) {
    if (Math.abs(o.x - a.x) > 3.3 || Math.abs(o.z - a.z) > 3.3) continue;
    const ahead = Math.min(at, 0.83);
    if (againstDoor(a.x + dx * ahead, a.z + dz * ahead, o, nav.leaves[o.id].open, 0.35)) {
      operate(o, a, field, !!options.officer);
    }
  }
  const x = a.x, z = a.z;
  slide(a, dx * delta, dz * delta, nav.leaves, 0.29);
  const stride = Math.hypot(x - a.x, z - a.z);
  a.speed = stride / dt;
  a.stalled = stride < delta * 0.47 ? a.stalled + dt : 0;
  a.gait += Math.PI * stride / (0.63 + 0.085 * a.speed);
  if (Math.floor(a.gait / Math.PI) > a.step) {
    a.step++;
    const material = surfaceAt(a.x, a.z);
    cue(material, a, options.guard ? 1.16 : options.quiet ? 0.2 : 0.51);
    if (options.guard && a.step % 2 === 1) cue('armour', a, 0.62);
  }
  return false;
}
