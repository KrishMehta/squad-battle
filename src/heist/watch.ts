import type { Difficulty } from '../contracts';
import type { Point } from '../sim/course';
import { exposure } from './lights';
import { avoid, eyeHeight, head, type Player } from './motion';
import { coords, face, mobile, stop, travel, type Field, type Mobile } from './movement';
import { patrolVoice } from './overheard';
import { chamber, spot, type PlanPoint } from './plan';
import { angle, distance, heading, limit, obstruction, relative, trace, type Leaves } from './space';

export type WatchMode = 'patrol' | 'listen' | 'search' | 'chase' | 'return' | 'dazed' | 'checking';
export interface Guard extends Mobile {
  name: string;
  patrol: Point[];
  waypoint: number;
  direction: number;
  mode: WatchMode;
  keep: number;
  suspicion: number;
  contact: number;
  last: Point;
  origin: Point;
  recently: number;
  reason: string;
  response: number;
  curiosity: number;
  visible: boolean;
  memory: string[];
  attention: number;
  fatigue: number;
  lockout: number;
  searchTurn: number;
  pursuing: boolean;
}

function sentry(name: string, seed: number, route: number[][]): Guard {
  const path = route.map(([x, z]) => spot(x, z));
  const i = Math.abs(seed) % path.length;
  const direction = (seed & 1) ? -1 : 1;
  const waypoint = (i + path.length + direction) % path.length;
  const p = path[i];
  return { ...mobile(p.x, p.z, heading(p, path[waypoint])), name, patrol: path, waypoint, direction, mode: 'patrol',
    keep: 0, suspicion: 0, contact: 0, last: p, origin: p, recently: 0, reason: '', response: 0, curiosity: 0,
    visible: false, memory: [], attention: 0, fatigue: 0, lockout: 0, searchTurn: 0, pursuing: false };
}

export function watch(seed: number, hard: boolean) {
  const guards = [
    sentry('Bel', seed + 1, [[-49, -37], [-26, -36], [-19, -42], [-40, -39], [-43, -28]]),
    sentry('Orr', seed + 4, [[-11, -38], [10, -38], [2, -33], [0, -18], [-2, -36], [-9, -40]]),
    sentry('Dale', seed + 2, [[20, -37], [39, -38], [45, -28], [50, -37], [28, -42]]),
    sentry('Nell', seed, [[-49, -50], [-40, -48], [-24, -60], [-26, -69], [-42, -67], [-39, -54]]),
    sentry('Ward', seed + 3, [[-3, -48], [3, -54], [2, -68], [-2, -78], [0, -92], [-2, -66], [-3, -59]]),
    sentry('Venn', seed + 6, [[34, -46], [25, -54], [23, -68], [34, -66], [42, -57], [48, -49]]),
    sentry('Enna', seed + 8, [[-48, -102], [-38, -97], [-22, -99], [-13, -104], [-34, -100], [-38, -90]]),
    sentry('Captain', seed + 5, [[4, -102], [23, -98], [39, -102], [14, -101], [-5, -98], [-12, -102]])
  ];
  if (hard) {
    guards.push(sentry('Kerr', seed, [[38, -90], [39, -98], [48, -100], [24, -102], [2, -97], [-5, -100]]));
    guards.push(sentry('Hale', seed, [[40, -117], [25, -114], [44, -112], [32, -124]]));
    guards.push(sentry('Cairn', seed, [[-39, -122], [-28, -115], [-39, -110], [-48, -115]]));
  }
  return guards;
}

export type Patrol = {
  player: Player;
  leaves: Leaves;
  guards: Guard[];
  extinguished: number[];
  detections: number;
  alerts: number;
  time: number;
  difficulty: Difficulty;
  marked: number;
  immunity: number;
  captured: boolean;
  carrying: boolean;
  grace: number;
  lastAlarm: number;
};

export function unauthorised(p: PlanPoint) {
  const r = chamber(p.x, p.z)!;
  return r.zone !== 'public' || (r.room === 'stairs' && p.z < -15);
}

export function observe(g: Guard, p: Player, leaves: Leaves, light: number, challenge = false) {
  const d = distance(g, p);
  const alert = g.mode === 'chase' || g.mode === 'search' || g.recently > 0;
  const spread = alert ? 1.26 : 0.91;
  const bearing = Math.abs(angle(heading(g, p) - g.yaw));
  if (d > 1.25 && bearing > spread + (challenge ? 0.18 : 0)) return 0;
  const range = (9.4 + 11.4 * light + Math.min(p.speed, 4) * 1.38) * (1 - p.low * 0.32) *
    (alert ? 1.32 : 1) * (challenge ? 1.25 : 1);
  if (d > range) return 0;
  const eye = relative(g, g.yaw, 0.08, 0, 1.68);
  if (Math.abs(eye.y - p.y - eyeHeight(p)) > 1.6 + d * 0.78) return 0;
  let fraction = 0;
  for (const [side, up] of [[0, 1], [-0.17, 0.74], [0.17, 0.74], [0, 0.51], [0, 0.2]]) {
    const sample = up === 1 ? head(p) : relative(p, p.yaw, 0.06, side + p.lean * up * 0.32, eyeHeight(p) * up);
    if (trace(eye, sample, leaves) > 0.998) fraction += 0.2;
  }
  if (!fraction) return 0;
  const angular = d < 1.25 ? 1 : 1 - 0.42 * Math.pow(bearing / (spread + 0.18), 3);
  const blend = limit(1 - d / range, 0.1, 1);
  return fraction * angular * blend * (0.47 + 1.14 * light + 0.16 * p.speed) * (1 - p.low * 0.46) +
    (d < 1.57 ? 1.24 : 0);
}

export function occupied(g: Guard) {
  return g.mode === 'dazed' || g.mode === 'checking';
}

export function distract(g: Guard, point: Point, reason: string, strength: number, seconds: number) {
  if (occupied(g) || g.mode === 'chase' && g.visible && reason !== 'projection') return false;
  if (g.response > strength && g.keep > 1) return false;
  g.mode = 'listen';
  g.last = coords(point);
  g.origin = coords(g);
  g.reason = reason;
  g.response = strength;
  g.keep = seconds;
  g.searchTurn = 0;
  g.curiosity = 0.22;
  g.attention = 0.95;
  g.contact = 0;
  g.pursuing = false;
  g.suspicion = limit(g.suspicion, 0.1, 0.63);
  if (g.memory[g.memory.length - 1] !== reason) {
    g.memory.push(reason);
    if (g.memory.length > 5) g.memory.shift();
  }
  stop(g);
  return true;
}

export function disturb(s: Patrol, at: Point, radius: number, reason: string) {
  const walk = reason === 'steps';
  for (const g of s.guards) {
    const d = distance(g, at);
    if (d > radius || occupied(g) || g.mode === 'chase' && (walk || g.visible)) continue;
    if (walk && (!unauthorised(at) || g.attention > 0 || g.visible)) continue;
    const ear = relative(g, g.yaw, 0, 0, 1.54);
    const source = { x: at.x, y: Math.max(at.y, spot(at.x, at.z).y + 1.12), z: at.z };
    const loud = reason === 'bell' || reason === 'alarm';
    const damping = obstruction(ear, source, s.leaves) * (loud ? 0.48 : 0.89);
    const audible = radius * (1 - damping) * (s.difficulty === 'expert' ? 1.25 : 1);
    if (d > audible) continue;
    const old = g.memory.includes(reason);
    const strength = (loud ? 2.6 : walk ? 0.48 : 1.2) * (1.25 - 0.51 * d / audible);
    if (old && !walk && !loud) g.recently = 15;
    distract(g, at, reason, strength, loud ? 30 : old ? 7 : 11);
  }
}

function standDown(g: Guard, duration: number) {
  stop(g);
  g.lockout = duration;
  g.contact = g.recently = g.suspicion = g.keep = g.response = 0;
  g.visible = g.pursuing = false;
  g.reason = '';
}

export function checkPass(g: Guard) {
  standDown(g, 9);
  g.mode = 'checking';
}

export function forget(g: Guard, duration: number) {
  standDown(g, duration);
  g.mode = 'dazed';
  g.memory.length = 0;
}

function discover(s: Patrol, g: Guard, field: Field, expert: boolean) {
  g.mode = 'chase';
  g.pursuing = true;
  g.suspicion = 1;
  g.keep = 4.2;
  g.recently = 28;
  g.last = coords(s.player);
  g.response = 2.54;
  g.contact = 0;
  s.detections++;
  s.marked = 5;
  if (s.time - s.lastAlarm > 3) {
    field.cue('danger', g);
    const line = s.carrying ? 'Stop! Put down that chart!' : 'Cadet! You have no business up here.';
    field.say(g.name, line, 4.63, patrolVoice(g.name, s.carrying ? 'chart' : 'alarm'));
    s.lastAlarm = s.time;
  }
  for (const h of s.guards) {
    if (g === h || distance(g, h) > (expert ? 35 : 17)) continue;
    if (obstruction(relative(g, 0, 0, 0, 1.5), relative(h, 0, 0, 0, 1.5), s.leaves) > 0.72) continue;
    const block = expert && s.carrying ? relative(s.player, s.player.yaw, 5.5) : s.player;
    distract(h, block, 'shout', 1.92, 13);
  }
}

function investigate(g: Guard, dt: number, field: Field, expert: boolean) {
  const officer = g.name === 'Captain' && (g.reason === 'map' || g.reason === 'alarm');
  const pace = g.reason === 'map' ? 2.9 : g.reason === 'shout' || g.reason === 'alarm' ? 3.2 : 1.91;
  if (g.curiosity > 0) {
    g.curiosity -= dt;
    face(g, g.last, dt);
  } else if (g.mode === 'listen') {
    if (travel(g, g.last, pace, dt, field, { guard: true, officer, stopAt: 1 }) || g.blocked) {
      g.mode = 'search';
      g.keep = Math.min(g.keep, g.reason === 'projection' ? 14 : expert ? 12 : 7);
      g.origin = coords(g);
    }
  } else {
    const t = g.keep;
    if (t > 0 && g.searchTurn < 2 && distance(g, g.origin) < 5.4) {
      if (g.searchTurn === 0) {
        g.yaw = angle(g.yaw + (g.direction < 0 ? -1 : 1) * 1.12 * dt);
        if (t < (expert ? 10 : 5)) {
          g.last = relative(g.origin, g.yaw, expert ? 5 : 2.6);
          g.searchTurn++;
        }
      } else if (travel(g, g.last, 1.42, dt, field, { guard: true, stopAt: 0.46 }) || g.blocked) g.searchTurn++;
    } else g.yaw = angle(g.yaw + 1.24 * dt);
  }
  if (g.keep <= 0) {
    g.mode = 'return';
    g.waypoint = g.patrol.reduce((best, p, i) => distance(g, p) < distance(g, g.patrol[best]) ? i : best, 0);
    g.response = 0;
    g.recently = 12;
    g.reason = '';
    stop(g);
  }
}

function circuit(g: Guard, dt: number, field: Field, expert: boolean) {
  if (g.keep > 0) {
    g.yaw = angle(g.yaw + g.direction * dt * (g.keep > 1.22 ? 0.55 : -0.71));
    return;
  }
  const target = g.patrol[g.waypoint];
  if (!travel(g, target, expert ? 1.88 : 1.49, dt, field, { guard: true }) && !g.blocked) return;
  if (g.mode === 'return' || g.memory.length > 2 && g.waypoint === 1) g.direction *= -1;
  g.mode = 'patrol';
  g.waypoint = (g.waypoint + g.direction + g.patrol.length) % g.patrol.length;
  g.keep = 1.94 + 1.11 * Math.cos(g.waypoint * 2.89 + g.origin.z);
  stop(g);
}

export function patrol(s: Patrol, dt: number, field: Field) {
  const p = s.player;
  const expert = s.difficulty === 'expert';
  const factor = expert ? 1.09 : s.difficulty === 'guided' ? 0.54 : 0.85;
  const light = exposure(p, s.extinguished);
  const target = unauthorised(p) && s.immunity <= 0;
  s.marked = Math.max(0, s.marked - dt);
  s.immunity = Math.max(0, s.immunity - dt);
  s.grace = Math.max(0, s.grace - dt);
  for (const g of s.guards) {
    g.attention -= dt;
    g.recently = Math.max(0, g.recently - dt);
    g.keep -= dt;
    g.lockout -= dt;
    if (occupied(g)) {
      if (g.lockout <= 0) g.mode = 'return';
      else continue;
    }
    const d = distance(g, p);
    const signal = d < 42 && target ? observe(g, p, s.leaves, light, expert) : 0;
    g.visible = signal > 0;
    const previous = g.suspicion;
    const memory = g.recently > 0 ? 1.36 : 1;
    const rate = signal * factor * memory * (s.carrying ? 1.26 : 1);
    g.suspicion = limit(g.suspicion + (signal ? rate : g.mode === 'chase' ? -0.061 : -0.133) * dt);
    if (g.visible) {
      if (g.suspicion >= 1 && g.mode !== 'chase') discover(s, g, field, expert);
      if (g.suspicion >= 0.22 && g.mode !== 'chase' && g.reason !== 'projection') {
        if (previous < 0.22 && g.attention <= 0) {
          field.cue('alert', g, 0.72);
          s.alerts++;
        }
        if (g.mode !== 'listen' || g.reason !== 'movement') {
          g.mode = 'listen';
          g.reason = 'movement';
          g.response = 1;
          g.curiosity = 0.37;
          g.searchTurn = 0;
          stop(g);
        }
        g.last = coords(p);
        g.keep = 9;
        g.attention = 0.74;
      }
    }
    if (g.mode === 'chase') {
      if (g.visible) {
        g.last = coords(p);
        g.keep = 3.72;
        g.contact = d < 1.28 ? g.contact + dt : Math.max(0, g.contact - dt * 1.7);
        if (g.contact > (expert ? 0.69 : s.difficulty === 'guided' ? 1.63 : 0.98)) s.captured = true;
      } else g.contact = Math.max(0, g.contact - dt);
      travel(g, g.last, expert ? 4.78 : 4.19, dt, field, { guard: true, officer: g.name === 'Captain', stopAt: 0.91 });
      face(g, g.last, dt);
      if (g.keep <= 0 || !target) {
        g.mode = 'search';
        g.keep = 9;
        g.pursuing = false;
        g.suspicion = 0.55;
        g.origin = coords(g);
        g.response = 0.8;
        g.searchTurn = 0;
        stop(g);
      }
    } else if (g.mode === 'listen' || g.mode === 'search') investigate(g, dt, field, expert);
    else circuit(g, dt, field, expert);
    avoid(g, s.guards, s.leaves, dt, 0.71);
  }
}
