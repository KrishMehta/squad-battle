import type { Input } from '../contracts';
import type { Point } from '../sim/course';
import { spot, surfaceAt, type Material, type PlanPoint } from './plan';
import { angle, limit, relative, slide, trace, type Leaves } from './space';

export function entrant(x = 0, z = 101.34) {
  return { ...spot(x, z), yaw: 0, pitch: -0.37, vx: 0, vz: 0, speed: 0, gait: 0, stamina: 1,
    crouching: false, low: 0, lean: 0, looking: 0, flame: false, flash: 0, gesture: 0, noise: 0, breath: 0 };
}
export type Player = ReturnType<typeof entrant>;

export const eyeHeight = (p: Player) => 1.63 - p.low * 0.51;
export const head = (p: Player) => relative(p, p.yaw, 0.035 + p.low * 0.09, p.lean * 0.42, eyeHeight(p));
export const pointAlong = (p: Player, depth: number) =>
  relative(head(p), p.yaw, depth * Math.cos(p.pitch), 0, depth * Math.sin(p.pitch));

const volume: Record<Material, number> = {
  carpet: 0.49, wood: 1.18, stone: 0.96, grass: 0.65, gravel: 1.29, metal: 1.45, mat: 0.71
};

export function walk(p: Player, leaves: Leaves, input: Input, dt: number, burden: number, recenter: boolean,
  step: (surface: Material, radius: number) => void, frozen = false) {
  if (input.pressed.has('crouch') && !frozen) p.crouching = !p.crouching;
  p.yaw = angle(p.yaw + input.lookX);
  p.looking = input.lookY ? 0 : p.looking + dt;
  p.pitch = limit(p.pitch + input.lookY, -1.505, 1.37);
  if (input.pressed.has('centre')) p.pitch = -0.05;
  if (recenter && p.looking > 2.6 && input.y > 0.6 && Math.abs(p.pitch) > 0.62) {
    p.pitch *= Math.exp(-dt * 0.66);
  }
  const easing = 1 - Math.exp(-dt * 12);
  p.low += (Number(p.crouching) - p.low) * easing;
  const lean = Number(input.held.has('right')) - Number(input.held.has('left'));
  const wantLean = p.lean + (lean - p.lean) * easing;
  const sprint = !p.crouching && input.held.has('run') && p.stamina > 0 && !lean;
  const speed = (sprint ? 4.95 : p.crouching ? 1.14 : 2.35) * (1 - 0.37 * burden) * (lean ? 0.5 : 1);
  const ratio = frozen ? 0 : speed / Math.max(1, Math.hypot(input.x, input.y));
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  p.vx += ((c * input.x + s * input.y) * ratio - p.vx) * easing;
  p.vz += ((s * input.x - c * input.y) * ratio - p.vz) * easing;
  const x = p.x, z = p.z;
  if (!frozen) slide(p, p.vx * dt, p.vz * dt, leaves);
  else p.vx = p.vz = 0;
  p.speed = Math.hypot(p.x - x, p.z - z) / dt;
  p.lean = wantLean * trace({ x: p.x, y: p.y + eyeHeight(p), z: p.z },
    relative(p, p.yaw, 0.16, wantLean * 0.5, eyeHeight(p)), leaves, 0.115);
  const old = Math.floor(p.gait / Math.PI);
  const stride = 0.61 + 0.094 * p.speed - 0.17 * p.low;
  p.gait += p.speed * dt * Math.PI / stride;
  p.stamina = limit(p.stamina + (sprint && p.speed > 2.6 ? -0.076 * (1 + burden) : 0.063) * dt);
  p.breath += dt * (2.32 + 2.5 * (1 - p.stamina) + 0.37 * p.speed);
  p.noise = Math.max(0, p.noise - dt * 23);
  p.gesture = Math.max(0, p.gesture - dt);
  p.flash = Math.max(0, p.flash - dt);
  if (old !== Math.floor(p.gait / Math.PI)) {
    const surface = surfaceAt(p.x, p.z);
    p.noise = (1.6 + 2.65 * p.speed) * volume[surface] * (1 - 0.6 * p.low) * (1 + burden * 0.55);
    step(surface, p.noise);
  }
}

export function visibleToPlayer(p: Player, target: Point, leaves: Leaves, reach: number, ignore = '') {
  const dx = target.x - p.x, dz = target.z - p.z;
  if (dx * dx + dz * dz > reach * reach || Math.abs(p.y + 1.05 - target.y) > 1.78) return false;
  const origin = head(p);
  if (trace(origin, target, leaves, 0, ignore) < 0.983) return false;
  // Never let the boom of the chase camera confer extra reach through a wall.
  if (trace({ x: p.x, y: origin.y - 0.12, z: p.z }, target, leaves, 0, ignore) < 0.978) return false;
  return true;
}

export function avoid(p: Point, near: PlanPoint[], leaves: Leaves, dt: number, radius = 0.76) {
  for (const q of near) {
    if (p === q) continue;
    const dx = p.x - q.x, dz = p.z - q.z;
    if (dx * dx + dz * dz > radius * radius) continue;
    const d = Math.hypot(dx, dz) || 0.03;
    const f = Math.min(dt * 7, 0.55) * (radius - d) / d;
    slide(p, (dx || 0.01) * f, dz * f, leaves, 0.29);
  }
}
