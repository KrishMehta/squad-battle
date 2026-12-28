import { MathUtils } from 'three';

import type { BootPlacement } from '../../rider/motion';
import { chamber, turnX, turnZ, type Chamber } from '../plan';

const { abs, cos, sin, PI } = Math;
const { clamp, lerp, smoothstep } = MathUtils;

const arc = PI / 42;
const widths = Array.from({ length: 42 }, (_, i) => {
  const a = (i + 0.5) * arc;
  return 10.98 * Math.tan(arc * 0.5) / Math.max(sin(a), abs(cos(a)));
});

// The rectangular stones in masonry.ts overlap toward the inside of
// the spiral. Use the exposed front edge of the higher tread.
export function tread(room: Chamber, x: number, z: number) {
  if (room.id !== 'spiral') {
    // Straight nosings project 31 mm. The upper landing projects 20 mm.
    const along = room.z1 - 2 - z + 0.031;
    const length = along < 17.5 ? 0.5 : 0.511;
    const step = along < 17.5 ? along * 2 : 35 + (along - 17.5) / length;
    return { step, count: 36, length, tx: 0, tz: -1, offset: 0.5 };
  }
  const dx = x - turnX, dz = z - turnZ;
  const radius = Math.max(4.1, Math.hypot(dx, dz));
  const angle = Math.atan2(-dx, dz) + (dx > 0 && dz < 0 ? 2 * PI : 0);
  const edge = (i: number) => i === 42 ? PI : (i + 0.5) * arc - Math.asin(widths[i] / radius);
  let i = clamp(Math.floor(angle / arc), 0, 41);
  while (i > 0 && angle < edge(i)) i--;
  while (i < 41 && angle >= edge(i + 1)) i++;
  const start = edge(i), span = edge(i + 1) - start;
  return { step: i + (angle - start) / span, count: 42, length: radius * span, tx: -cos(angle), tz: -sin(angle), offset: 0.45 };
}

type Velocity = { vx: number; vz: number };
type Site = { x: number; z: number; level: number; index: number };
type Step = { time: number; phase: number; x: number; z: number; from: Site; to: Site };

function plant(room: Chamber, x: number, z: number, prev: Site | undefined, dt: number, walk: number): Site {
  const { step, count, length, tx, tz, offset } = tread(room, x, z);
  // Keep the loaded foot on its tread through slight changes in heading.
  // At rest the pose depends only on the saved position and orientation.
  const i = prev && walk > 0.98 && step >= prev.index - 0.415 && step < prev.index + 0.815
    ? prev.index : clamp(Math.floor(step + 0.36), -1, count);
  const level = room.base + (6 / count) * clamp(i + offset, 0, count);
  const center = i < 0 ? Math.min(step, -0.44) : i >= count ? Math.max(step, count + 0.18) :
    i + clamp(step - i, 0.24, 1 - 0.206 / length);
  const shift = (center - step) * length;
  const next = { x: x + shift * tx, z: z + shift * tz, level, index: i };
  if (!prev) return next;

  // When turning in place, raise the ankle before moving over a nose.
  // Limit the speed of the correction even on a change of direction.
  const d = Math.hypot(next.x - prev.x, next.z - prev.z, next.level - prev.level);
  const t = Math.min(1 - Math.exp(-dt * 31), dt * 3.67 / Math.max(0.01, d));
  // Wait for the heel to clear the old tread before lowering it.
  const run = (prev.x - next.x) * tx + (prev.z - next.z) * tz;
  const up = next.level < prev.level ? t * (1 - smoothstep(run, 0.036, 0.108)) :
    t + 3.95 * t * (1 - t) * smoothstep(d, 0.05, 0.18);
  const raised = lerp(prev.level, next.level, Math.min(1, up));
  const across = t * (1 - smoothstep(next.level - raised, 0.004, 0.058));
  return { x: lerp(prev.x, next.x, across), z: lerp(prev.z, next.z, across), level: raised, index: i };
}

export function stairSupport(velocity?: Velocity): BootPlacement {
  const feet: Record<number, Step | undefined> = {};
  return (group, foot, gait) => {
    const p = group.position, size = group.scale.y;
    const room = chamber(p.x, p.z);
    const { side, slope, height, roll, phase, duty, speed, walk, air, crouch } = gait;
    if (room?.room !== 'stairs') return;
    const c = cos(group.rotation.y), s = sin(group.rotation.y);
    const landing = room.id === 'spiral' ? p.x - turnX : Math.max(p.z - room.z1 + 2, room.z0 + 2 - p.z);
    const weight = 1 - smoothstep(landing, 0.5, 1.42);
    if (!weight) return;

    // Guards face their route. The player can back down or sidestep.
    // Match the gait distances in motion.ts and movement.ts.
    const speedXZ = velocity ? Math.hypot(velocity.vx, velocity.vz) : 0;
    const dx = velocity && speedXZ > 0.05 ? velocity.vx / speedXZ : -s;
    const dz = velocity && speedXZ > 0.05 ? velocity.vz / speedXZ : -c;
    const stride = velocity ? 0.61 + 0.094 * speed - 0.17 * crouch : 0.63 + 0.085 * speed;
    const ascent = room.id === 'spiral'
      ? (dx * (turnZ - p.z) + dz * (p.x - turnX)) / Math.max(4.1, Math.hypot(p.x - turnX, p.z - turnZ)) : -dz;
    const width = side * (0.071 + crouch * 0.045);
    const x = lerp(foot.ankle.x, width, walk) - 0.076 * sin(foot.yaw);
    const strafe = (c * dx - s * dz) * walk;
    const z = lerp(foot.ankle.z - height * sin(slope) + roll, 0, walk) - 0.076 * cos(foot.yaw) - side * 0.111 * strafe;
    const ax = p.x + (c * x + s * z) * size, az = p.z + (c * z - s * x) * size;
    let previous = feet[side];
    const dt = previous ? gait.time - previous.time : 0;
    if (previous && (dt > 0.18 || Math.hypot(previous.x - p.x, previous.z - p.z) > 1)) previous = undefined;

    // Project the stance point into the world from the current phase.
    // It stays fixed during support. Only the airborne boot swings ahead.
    const target = (delta: number, site?: Site) => {
      const d = ((duty * 0.46 - phase + delta) * 2 * stride + Math.min(ascent, 0) * 0.098) * walk;
      return plant(room, ax + dx * d, az + dz * d, site, dt, walk);
    };
    const landed = previous && previous.phase > phase;
    const from = target(0, landed ? previous?.to : previous?.from);
    const to = target(1, landed || !air ? undefined : previous?.to);
    feet[side] = { time: gait.time, phase, x: p.x, z: p.z, from, to };

    // Lift first on ascent. Reach out first on descent.
    const along = clamp((to.level - from.level) * 4, -1, 1);
    const next = smoothstep(air, 0.025 + 0.025 * along, 0.958 + 0.042 * along);
    const y = lerp(from.level, to.level, smoothstep(air, 0.155 - along * 0.155, 0.845 - along * 0.155));
    const rx = (lerp(from.x, to.x, next) - p.x) / size;
    const rz = (lerp(from.z, to.z, next) - p.z) / size;
    const lift = 0.105 * sin(PI * air) * walk;
    const lateral = side * Math.max(0.059 - 0.37 * walk, side * (c * rx - s * rz + 0.076 * sin(foot.yaw)));
    foot.ankle.x = lerp(foot.ankle.x, lateral, weight);
    foot.ankle.z = lerp(foot.ankle.z, s * rx + c * rz + 0.076 * cos(foot.yaw) - roll, weight);
    foot.ankle.y = lerp(foot.ankle.y, height + (y - p.y) / size + lift, weight);
    foot.pitch -= slope * weight;
  };
}
