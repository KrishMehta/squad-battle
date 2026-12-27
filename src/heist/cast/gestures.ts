import type { RiderPose } from '../../rider';
import type { Point } from '../../sim/course';
import { head } from '../motion';
import { floorY } from '../plan';
import { angle, distance, heading, limit, relative } from '../space';
import { intel, type Cadet } from '../squad';
import type { Operation } from '../state';
import type { Guard } from '../watch';
import type { Actor } from './actor';
import type { Brace } from './brace';
import type { Step } from './track';

const { sin, cos } = Math;
export const focus = (p: Point, lift = 1.57) => ({ x: p.x, y: p.y + lift, z: p.z });

function walking(c: Step, low = false): RiderPose {
  const x = Math.sin(c.yaw) * 0.23, z = -Math.cos(c.yaw) * 0.23;
  const grade = floorY(c.x + x, c.z + z) - floorY(c.x - x, c.z - z);
  return {
    state: low ? 'crouch' : c.speed > 0.11 ? 'move' : 'idle',
    phase: c.gait, speed: c.speed, slope: Math.abs(grade) > 0.41 ? 0 : Math.atan(grade / 0.46), wind: 0.14
  };
}

function signet(actor: Actor, c: Cadet, pose: RiderPose, t: number, weight: number) {
  const height = c.crouch ? 0.412 : 0;
  const lift = Math.sin(c.focus * 2.2) * 0.062;
  const shake = 0.008 * Math.cos(t * 24);
  switch (c.name) {
    case 'Liam':
      // Shield the eyes while taking a long look.
      actor.hand(pose, 1, 0.081, 1.654 - height, -0.192, weight, [-1, 0, -0.13], [0, -1, 0], 0.096);
      pose.gazeYaw = 0.32 * Math.sin(t * 1.05);
      break;
    case 'Imogen':
      actor.hand(pose, 1, 0.013, 1.539 - height, -0.603, weight, [0, 1, -0.32], [0, 0.24, -1], 0.147);
      actor.hand(pose, -1, -0.31, 1.17 - height, -0.315, weight, [0.31, -1, 0.01], [1, 0.1, 0], 0.429);
      break;
    case 'Rhiannon':
      actor.hand(pose, 1, 0.115, 1.252 - height, -0.63 + 0.27 * weight, weight,
        [-0.1, 0.44, -1], [0, 1, 0.36], 0.169 + weight * 0.51);
      break;
    case 'Nadine':
      for (const side of [-1, 1]) {
        actor.hand(pose, side, side * (0.13 + 0.076 * Math.cos(t * 3.6)), 1.288 + side * lift - height,
          -0.502, weight, [-side * 0.224, 0.71, -0.51], [-side * 0.27, -0.35, -1], 0.162);
      }
      break;
    case 'Quinn':
      for (const side of [-1, 1]) {
        actor.hand(pose, side, side * 0.133, 1.536 - height, -0.124, weight,
          [-side * 0.276, 0.68, -0.32], [-side, 0, -0.2], 0.224);
      }
      pose.gazePitch = -0.21;
      break;
    case 'Ridoc':
      actor.hand(pose, 1, 0.122, 1.171 + lift - height, -0.587, weight, [0.138, 0.546, -1], [0, -1, -0.52], 0.259);
      break;
    case 'Sawyer':
      actor.hand(pose, 1, 0.15 + shake, 1.102 - height, -0.549, weight, [-0.25, 0.04, -1], [-1, 0.15, 0.12], 0.69);
      actor.hand(pose, -1, 0.016, 1.041 - height, -0.439, weight, [1, -0.095, -0.42], [0, 1, 0], 0.37);
      break;
    case 'Emery':
      actor.hand(pose, -1, -0.31, 1.561 - height, -0.345, weight, [0.16, 0.61, -1], [0, 1, 0.55], 0.093);
      actor.hand(pose, 1, 0.25, 1.472 + lift - height, -0.401, weight, [0.12, 0.75, -1], [0, 1, 0.55], 0.118);
      pose.gazePitch = 0.37;
      break;
    case 'Heaton':
      actor.hand(pose, 1, 0.267, 1.86 - height, -0.339, weight, [0.02, 1, -0.15], [0, -0.1, -1], 0.18);
      break;
  }
}

export function companion(actor: Actor, c: Cadet, i: number, s: Operation, dt: number, time: number, brace?: Brace) {
  const pose = walking(actor.track.pose, c.crouch && !brace);
  const player = head(s.player);
  const active = c.focus > 0 || c.gesture > 0.2;
  const projection = c.name === 'Quinn' && !!s.decoy;
  const talks = s.line.by.startsWith(c.name) && s.line.age < s.line.hold;
  const thinking = s.stage === 'planning' && !s.plan.set;
  const close = distance(c, s.player) < 5;
  const forward = Math.abs(angle(heading(c, player) - c.yaw)) < 1.32;
  const check = s.selected === c.name && (s.page === 'members' || s.page === 'orders' || s.page === 'assign');
  const t = time + i * 1.63;
  let target: Point | undefined;
  const used = c.tired > 0 ? c.tired / 12 : 0;
  pose.stamina = limit(c.reserve * 0.55 + 0.45 - 0.31 * used);
  actor.nod = -Math.sin(Math.PI * limit(c.nod * 1.3)) * 0.254 - 0.031 * Math.sin(t * 3.4) * Number(talks);
  if (thinking) {
    const map = s.page === 'map' || s.page === 'plan' || s.page === 'assign';
    const listen = talks || check || (Math.sin(t * 0.49) > 0.42 && !map);
    const speaker = s.mates.find(m => m.name === s.line.by);
    const officerSpeaking = s.intro < 10.72 && s.mode !== 'practice';
    target = listen ? player : officerSpeaking ? { x: 0.79, y: 1.68, z: 96.58 } :
      speaker && !map ? focus(speaker) : { x: 0.56 * Math.sin(t), z: 99.13, y: 0.935 };
    if (c.name === 'Imogen') {
      // Rest one hand on the chart and draw the planned route with the other.
      const x = s.plan.entry === 'West' ? -0.246 : s.plan.entry === 'East' ? 0.205 : 0.071;
      const side = c.yaw > 0 ? -1 : 1;
      actor.hand(pose, 1, x * side + 0.046 * sin(t * 1.4), 1.018 + (talks ? 0.052 * sin(4.2 * t) : 0),
        -0.607 - 0.039 * sin(t * 2.17), 0.976, [-0.19, -0.18, -1], [0, -1, 0.09], 0.116);
      actor.hand(pose, -1, -0.246, 0.923, -0.518, 0.91, [0.12, -0.22, -1], [0, -1, 0], 0.15);
    } else if (i === 1 || i === 6) {
      const emphasis = talks ? limit(Math.min(s.line.age, s.line.hold - s.line.age) * 3.6) : 0;
      actor.hand(pose, 1, -0.097 + emphasis * 0.213, 1.215 + emphasis * (0.109 + sin(t * 5.1) * 0.064),
        -0.19 - 0.186 * emphasis, 0.91, [-1 + 0.576 * emphasis, 0.18, -emphasis],
        [0.313 * emphasis, -0.67 + emphasis * 1.45, 0.41], 0.351 - emphasis * 0.166);
      actor.hand(pose, -1, 0.112, 1.091, -0.201, 0.92, [1, 0.16, 0], [0, 0.76, 0.22], 0.403);
    } else if (i === 3 || i === 4) {
      const side = i === 3 ? 1 : -1;
      actor.hand(pose, side, side * 0.158, i === 3 ? 0.955 : 0.927, -0.542, 0.945, [0, -0.27, -1], [0, -1, 0.17], 0.162);
    } else if (i === 5) {
      actor.hand(pose, -1, -0.076, 1.461, -0.188, 0.82, [0.59, 1, 0.34], [0.76, 0, 1], 0.367);
    }
  } else if (brace) {
    target = brace.edge;
  } else if (active || projection) {
    const nearGuard = c.aim.guard ? s.guards.find(g => g.name === c.aim.guard) : undefined;
    if (c.name !== 'Liam') target = nearGuard ? focus(nearGuard) : c.aim.point;
  } else if (c.order === 'watch') {
    pose.gazeYaw = 0.28 * Math.sin(t * 1.34);
    pose.gazePitch = -0.106;
  } else if (close && forward && (!c.speed || c.nod > 0 || talks)) target = player;

  const power = brace ? 0 : c.focus > 0 ? limit(c.focus / (0.33 * intel[c.name].time)) :
    projection ? 0.863 : limit((c.gesture - 0.112) / 0.553);
  actor.signal += (power - actor.signal) * (1 - Math.exp(-dt * 15));
  if (brace) brace.grip(pose);
  else if (actor.signal > 0.013) signet(actor, c, pose, t, actor.signal);
  else if (c.nod > 0 && !thinking) {
    actor.hand(pose, 1, 0.143, c.crouch ? 0.826 : 1.292, -0.215, Math.sin(c.nod * Math.PI),
      [-1, 0.68, 0], [0.12, 0, 1], 0.435);
  }
  actor.pose(dt, pose, target, talks, talks && c.name === 'Ridoc' ? 0.22 : 0);
}

export function onWatch(actor: Actor, g: Guard, s: Operation, dt: number, t: number, mouth?: number) {
  const pose = walking(actor.track.pose);
  const alert = g.mode === 'listen' || g.mode === 'search';
  const chase = g.mode === 'chase';
  const dazed = g.mode === 'dazed';
  const winded = limit(g.fatigue * 0.069);
  const glancing = 0.163 * sin(t * 1.01 + g.patrol.length);
  pose.stamina = Math.max(0.16, 1 - winded);
  pose.gazeYaw = glancing * Number(!g.visible && !alert);
  actor.nod = 0;
  let target: Point | undefined;
  if (g.mode === 'checking') {
    const age = s.time - (s.passAt ?? s.time);
    if (age < 3.2 && distance(g, s.player) < 6) {
      const read = limit((age - 0.22) / 0.32) * limit((1.57 - age) / 0.47);
      target = relative(head(s.player), s.player.yaw, 0.33 * read, 0.196 * read, -0.18 * read);
      pose.gazeYaw = 0;
    }
    actor.nod = -0.18 * sin(Math.PI * limit((age - 0.76) / 0.54));
    const wave = sin(Math.PI * limit((age - 1.12) / 1.26));
    actor.hand(pose, 1, 0.19 + 0.24 * wave, 1.091 + 0.38 * wave, -0.34, 0.42 + 0.49 * wave,
      [0.64, 0.4, -0.4], [-0.45, 0.73, -0.09], 0.22);
  } else if (dazed) {
    pose.state = 'exhausted';
    actor.nod = -0.291 + 0.046 * cos(t * 5.9);
    actor.hand(pose, -1, -0.112, 1.466, -0.312, 0.914, [0.17, 1, 0.19], [1, 0.085, 0.06], 0.223);
  } else if (alert || chase || g.suspicion > 0.22) {
    target = g.visible ? head(s.player) : focus(g.last, 1.04);
    const warn = chase || g.suspicion > 0.68;
    const side = warn ? 1 : -1;
    const height = warn ? 1.348 : 1.224;
    actor.hand(pose, side, side * 0.219, height, warn ? -0.565 : -0.318, chase ? 0.531 : 0.794,
      [0.047, warn ? 0.54 : -0.28, -1], [-0.74 * side, -0.386, -0.404], warn ? 0.276 : 0.556);
  } else if (g.speed < 2.61) {
    actor.hand(pose, 1, 0.164, 1.016, -0.115, 0.777, [0.181, -0.965, -0.055], [-1, 0, 0.27], 0.451);
  }
  actor.pose(dt, pose, target, dazed ? false : mouth ?? g.suspicion > 0.81);
}
