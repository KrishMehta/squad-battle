import type { Cue } from '../audio/types';
import type { Point } from '../sim/course';
import { dossier, pins, table, warMap, type Submission } from './intelligence';
import { lamps } from './lights';
import { avoid, head } from './motion';
import { coords, face, mobile, stop, travel, type Field, type Mobile } from './movement';
import { byDoor, chamber, doors, inside, rooms, spot } from './plan';
import { distance, limit, openFloor, pushSide, relative, trace } from './space';
import { distract, forget, occupied, type Guard, type Patrol } from './watch';

export const team = ['Imogen', 'Liam', 'Rhiannon', 'Nadine', 'Quinn', 'Sawyer', 'Ridoc', 'Emery', 'Heaton'] as const;
export type Name = typeof team[number];
export const roles = ['Follow', 'Lookout', 'Reserve', 'Vanguard'] as const;
export type Role = typeof roles[number];
export type Way = 'West' | 'Centre' | 'East';
export const routes: Way[] = ['West', 'Centre', 'East'];
export const contingencies = ['Cover', 'Scatter', 'Wind'] as const;
export type Contingency = typeof contingencies[number];

export const intel: Record<Name, { rider: number; title: string; line: string; cue: Cue; cost: number; time: number; reach: number }> = {
  Imogen: { rider: 6, title: 'Break pursuit', cue: 'memory', cost: 0.72, time: 0.81, reach: 2.4,
    line: 'She leads us. Send her in fast and close to take the last few seconds of a guard’s memory. Other witnesses still remember.' },
  Liam: { rider: 10, title: 'Farsight', cue: 'sight', cost: 0.24, time: 0.92, reach: 32,
    line: 'Give him a clear view. He calls out patrols and plots their positions on the plan for forty seconds.' },
  Rhiannon: { rider: 1, title: 'Retrieve', cue: 'retrieve', cost: 0.44, time: 1.39, reach: 11,
    line: 'She can draw a loose object across open space, hold a chart pin or take some weight off the roll on the way out.' },
  Nadine: { rider: -1, title: 'Unweave', cue: 'ward', cost: 0.39, time: 2.43, reach: 2.2,
    line: 'Bring her to a ward to loosen its anchor. A warden’s notes in the Registry will help her release a second ring.' },
  Quinn: { rider: -1, title: 'Project', cue: 'projection', cost: 0.52, time: 1.15, reach: 36,
    line: 'Choose a patch of floor. A likeness draws the nearest guard for a few breaths. Her body stays behind and needs cover.' },
  Sawyer: { rider: 3, title: 'Shape metal', cue: 'bend', cost: 0.36, time: 1.82, reach: 2.1,
    line: 'He can bend a lock, raise the spiral bolt, silence a warning thread or free a map fastening. Heat and wards resist him.' },
  Ridoc: { rider: 2, title: 'Freeze', cue: 'ice', cost: 0.38, time: 1.4, reach: 4.6,
    line: 'Freeze the valve to cool both latches quietly, or point to one hot lock. He can also silence bells and jam a closed door.' },
  Emery: { rider: -1, title: 'Quiet wind', cue: 'wind', cost: 0.49, time: 1.14, reach: 10,
    line: 'Put out a nearby chandelier and muffle our footsteps. Keep him close to help lift the chart on the run back.' },
  Heaton: { rider: -1, title: 'Rally', cue: 'signal', cost: 0.54, time: 1.36, reach: 9,
    line: 'Heaton calls a change of watch. Cadets in earshot catch their breath and recover concentration for the next signal.' }
};
export interface Aim {
  point: Point;
  door?: string;
  file?: string;
  guard?: string;
  pin?: number;
  name?: Name;
  map?: boolean;
}
export type Order = 'follow' | 'wait' | 'move' | 'watch' | 'cast' | 'stage' | 'brace';
export type Cadet = Mobile & {
  name: Name;
  order: Order;
  aim: Aim;
  role: Role;
  reserve: number;
  focus: number;
  channel: number;
  delay: number;
  tired: number;
  nod: number;
  notice: number;
  yielding: number;
  status: string;
  crouch: boolean;
};
export interface Plan {
  entry: Way;
  exit: Way;
  backup: Contingency;
  target: Submission;
  set: boolean;
}
export const initialPlan = (): Plan => ({ entry: 'West', exit: 'Centre', backup: 'Cover', target: 'map', set: false });
export const nearTable = [
  [-0.08, 97.09], [-1.56, 97.08], [1.48, 97.04], [2.77, 98.95], [-2.74, 98.76],
  [-2.67, 100.11], [2.81, 100.17], [2.6, 97.38], [-2.81, 97.34]
];
export function cadets(): Cadet[] {
  return team.map((name, i) => {
    const [x, z] = nearTable[i];
    const role: Role = i === 1 ? 'Lookout' : i === 6 ? 'Reserve' : i === 8 ? 'Vanguard' : 'Follow';
    return { ...mobile(x, z, Math.atan2(-x, z - table.z)), name, role, order: 'wait' as const,
      aim: { point: spot(x, z) }, reserve: 1, focus: 0, channel: 0, delay: 0, tired: 0, nod: 0, notice: 0,
      yielding: 0, status: 'At the table', crouch: false };
  });
}

export interface Squad extends Patrol {
  plan: Plan;
  mates: Cadet[];
  markedGuards: Record<string, number>;
  combo: number;
  casts: number;
  orders: number;
  coordinated: number;
  actions: string[];
  items: string[];
  insights: string[];
  read: string[];
  assist: number;
  wind: number;
  decoy: (Point & { life: number; guard: string }) | null;
  engaged: number[];
  slack: Record<string, number>;
  support: string;
  pending: string;
  commandTime: number;
  valve?: { at: number; frozen: boolean };
}

export const mate = (s: Squad, name: Name) => s.mates[team.indexOf(name)];
export const sight = (p: Point, q: Point, s: Patrol, door = '') =>
  trace(relative(p, 0, 0, 0, 1.4), q, s.leaves, 0, door) >= 0.975;

export const ready = (c: Cadet) => c.reserve + 1e-6 >= intel[c.name].cost && c.tired <= 0;
export const waiting = (s: Squad) => s.mates.filter(c => c.order === 'stage');
// Leave the search lanes open. Each post has a clear approach and looks
// towards an entrance or the map. A small party can stay together instead.
const posts: Record<Name, [Point, Point]> = {
  Imogen: [spot(3.91, -113.61), byDoor.office],
  Liam: [spot(-2.64, -109.14), byDoor.office],
  Rhiannon: [spot(5.38, -118.16), warMap],
  Nadine: [spot(-6.43, -116.21), byDoor.private],
  Quinn: [spot(-4.19, -121.79), byDoor.private],
  Sawyer: [spot(4.52, -121.71), warMap],
  Ridoc: [spot(-3.42, -114.81), byDoor.private],
  Emery: [spot(6.04, -108.31), byDoor.cloak],
  Heaton: [spot(2.48, -109.45), byDoor.office]
};

function coverStudy(s: Squad) {
  if (s.carrying || !inside(s.player.x, s.player.z, rooms.office)) return false;
  return s.mates.filter(c => c.order === 'follow' && !(c.name === 'Quinn' && s.decoy)).length > 2;
}

export const info = (s: Squad, name: Name) => {
  const c = mate(s, name);
  return c.blocked ? 'Cut off' : c.tired > 0 ? 'Resting' : c.focus > 0 ? 'Concentrating' :
    c.order === 'stage' ? 'On signal' : c.order === 'brace' ? 'Holding' :
    c.order === 'cast' ? 'Moving in' : c.order === 'watch' ? 'Lookout' :
    c.order === 'follow' && coverStudy(s) && inside(c.x, c.z, rooms.office) ? 'Covering' :
    c.order === 'follow' ? 'Following' : c.order === 'move' ? 'Moving' : 'Waiting';
};
export function join(s: Squad, field: Field, acknowledge = true) {
  for (const c of s.mates) instruct(s, field, c.name, 'follow', { point: coords(s.player) }, true);
  if (acknowledge) field.say('Imogen', 'Close up. Leave a path for the one in front.');
}

export const approach = (route: Way) => route === 'West' ? spot(-44, 58) : route === 'East' ? spot(44, 58) : spot(-2, 46);

export function deploy(s: Squad, field: Field) {
  s.plan.set = true;
  for (const c of s.mates) {
    const order = c.role === 'Lookout' ? 'watch' : c.role === 'Vanguard' ? 'move' : c.role === 'Reserve' ? 'wait' : 'follow';
    const point = order === 'follow' ? coords(s.player) : order === 'wait' ? coords(c) : approach(s.plan.entry);
    instruct(s, field, c.name, order, { point }, true);
  }
}

export function loose(s: Squad, id: string) {
  const file = dossier[id];
  return (file?.kind === 'object' || file?.kind === 'paper') && !s.items.includes(id);
}

export function instruct(s: Squad, field: Field, name: Name, order: Order, aim: Aim, silent = false) {
  const c = mate(s, name), spell = intel[name];
  const cast = order === 'cast' || order === 'stage';
  if (cast && !ready(c)) {
    field.say(name, 'Give me a little time. I can barely hold a thread.');
    return false;
  }
  if (cast) {
    const d = aim.door ? byDoor[aim.door] : null;
    if (name === 'Nadine' && (!d || d.lock !== 'ward' || s.leaves[d.id].released)) {
      field.say(name, 'Show me an unbroken ward on one of the General’s doors.');
      return false;
    }
    if (!d && (name === 'Ridoc' && aim.file !== 'pump' || name === 'Sawyer' && aim.pin == null && !aim.map)) {
      field.say(name, name === 'Sawyer' ? 'Point to a metal lock, alarm or chart pin.' : 'Show me a door or the steam valve in the mess.');
      return false;
    }
    if (name === 'Ridoc' && aim.file === 'pump' && s.items.includes('pump')) {
      field.say(name, 'Both latches are already cold.');
      return false;
    }
    if (name === 'Rhiannon' && aim.file && !s.carrying && !loose(s, aim.file)) {
      field.say(name, aim.file === 'pump' ? 'That wheel is fixed. Ridoc can seal it with ice.' : 'Show me a loose object I can draw to us.');
      return false;
    }
    if (name === 'Rhiannon' && !aim.file && !aim.map && aim.pin == null && !s.carrying) {
      field.say(name, 'Which object? Look straight at it and signal again.');
      return false;
    }
    if (name === 'Imogen' && !aim.guard) {
      const g = closestGuard(s, aim.point, 8) ?? closestGuard(s, s.player, 13);
      if (!g) {
        field.say(name, 'I need a sentry in reach. Point to one if you can.');
        return false;
      }
      aim = { guard: g.name, point: coords(g) };
    }
  }
  c.order = order;
  c.aim = { ...aim, point: coords(aim.point) };
  if (order === 'wait') c.aim.point = coords(c);
  c.nod = 1;
  c.focus = 0;
  c.status = '';
  stop(c);
  if (silent) return true;
  s.player.gesture = 0.94;
  s.orders++;
  field.cue('signal');
  const line = { follow: 'On your heels.', wait: 'I’ll stay here.', move: 'Moving to your mark.',
    watch: 'I’ll keep watch from there.', brace: 'I’ll take that end.', cast: spell.title + '. On my way.', stage: 'Ready on your signal.' }[order];
  field.say(name, line, 2.35);
  return true;
}

export function release(s: Squad, field: Field) {
  const queue = waiting(s);
  if (!queue.length) return false;
  for (const c of queue) {
    c.order = 'cast';
    c.nod = 1;
  }
  s.player.gesture = 0.94;
  s.coordinated += queue.length > 1 ? 1 : 0;
  s.commandTime = s.time;
  field.cue('signal');
  field.say('Imogen', queue.length > 1 ? 'Together. Now.' : 'Go.', 1.72);
  return true;
}

export function closestGuard(s: Patrol, p: Point, radius: number, requireSight = false) {
  let best: Guard | undefined;
  for (const g of s.guards) {
    const d = distance(g, p);
    if (d >= radius || occupied(g)) continue;
    if (requireSight && !sight(g, relative(p, 0, 0, 0, 1.21), s)) continue;
    radius = d;
    best = g;
  }
  return best;
}

export function bearer(s: Squad) {
  let best: Cadet | undefined;
  for (const c of s.mates) {
    if (c.name === 'Quinn' && s.decoy || c.order === 'stage' || c.order === 'cast') continue;
    if (distance(c, warMap) > 7.75 || chamber(c.x, c.z)?.id !== 'office') continue;
    if (!best || c.name === 'Rhiannon' || c.order === 'brace') best = c;
  }
  return best;
}

export function burden(s: Squad) {
  if (!s.carrying) return 0;
  const near = s.mates.some(m => distance(s.player, m) < 4.6 && m.order === 'follow' && sight(m, head(s.player), s));
  return limit((near ? 0.73 : 1) - (s.assist > 0 ? 0.48 : 0) - (s.wind > 0 ? 0.23 : 0), 0.14, 1);
}

function power(s: Squad, c: Cadet, field: Field) {
  const target = c.aim;
  const spell = intel[c.name];
  const o = target.door ? byDoor[target.door] : undefined;
  const d = o && s.leaves[o.id];
  const pin = target.pin ?? (s.engaged.includes(0) ? 1 : 0);
  const p = target.point;
  let line = '';
  const fail = (reason: string) => {
    field.say(c.name, reason);
    c.tired = 1.2;
  };
  switch (c.name) {
    case 'Imogen': {
      const g = s.guards.find(g => g.name === target.guard);
      if (!g || distance(c, g) > 3.2) return fail('He got away from me.');
      forget(g, 16);
      line = 'He won’t remember that. Keep moving.';
      break;
    }
    case 'Liam': {
      let count = 0;
      for (const g of s.guards) {
        if (distance(g, c) >= 57 || !sight(c, relative(g, 0, 0, 0, 1.68), s)) continue;
        s.markedGuards[g.name] = s.time + 40;
        count++;
      }
      line = count ? 'I have eyes on ' + count + '. Check the plan for their positions.' : 'No movement in my line of sight. These walls are thick.';
      break;
    }
    case 'Nadine':
      if (!o || !d || d.released) return fail('It’s already open.');
      s.slack[o.id] = s.items.includes('knots') ? 2 : 1;
      line = s.slack[o.id] === 1 ? 'The outer ring is loose. Start in the middle.' : 'Two threads free. Turn the inner ring.';
      break;
    case 'Quinn': {
      const guard = closestGuard(s, p, 26, true) ?? closestGuard(s, p, 12);
      if (!guard || !distract(guard, p, 'projection', 3.2, 23)) return fail('No one took the bait. Put my likeness in the open.');
      s.decoy = { ...coords(p), y: spot(p.x, p.z).y, life: 15, guard: guard.name };
      guard.yaw = Math.atan2(p.x - guard.x, guard.z - p.z);
      line = 'That one’s mine. Go before he gets too close.';
      break;
    }
    case 'Rhiannon': {
      if (s.carrying) {
        s.assist = 44;
        line = 'Let me take some of that weight.';
      } else if (target.pin != null || target.map) {
        if (s.engaged.includes(pin)) return fail('That pin is already up.');
        s.engaged.push(pin);
        line = 'I have the ring. Get the other end.';
      } else {
        const file = dossier[target.file!];
        if (!loose(s, target.file!)) return fail('It has to be loose.');
        s.pending = file.id;
        line = 'Got it. Have a look at this.';
      }
      break;
    }
    case 'Sawyer': {
      if (target.pin != null || target.map) {
        if (s.engaged.includes(pin)) return fail('No tension left in that pin.');
        s.engaged.push(pin);
        line = 'That pin will stay up.';
      } else if (o && d) {
        if (!d.released && ['bolt', 'key', 'seal'].includes(o.lock!)) {
          d.released = true;
          line = 'The bolt is clear. Mind the warning thread.';
          field.nav.refresh();
        } else if (!d.muted) {
          d.muted = true;
          line = 'I’ve bent the clapper. The bell won’t sound.';
        } else return fail('Nothing left to bend here. Try the steam or ward first.');
      } else return fail('Show me the fitting.');
      break;
    }
    case 'Ridoc':
      if (target.file === 'pump') {
        if (s.items.includes('pump')) return fail('Both latches are already cold.');
        s.valve = { at: s.time, frozen: true };
        s.items.push('pump');
        line = 'Both latches are cold. No whistle.';
        break;
      }
      if (!o || !d) return fail('Hold still. I can’t see the door.');
      if (o.lock === 'heat' && !d.released) {
        d.released = true;
        line = 'Cold enough to touch. Open it.';
        field.nav.refresh();
      } else if (!d.muted) {
        d.muted = true;
        line = 'The bell is frozen solid.';
      } else if (Math.abs(d.open) < 0.08) {
        d.frozen = 14;
        line = 'That buys us fourteen seconds. Use them.';
      } else return fail('Close it first. Then I can jam it.');
      break;
    case 'Emery': {
      let nearest = 8, index = -1;
      for (const [i, l] of lamps.entries()) {
        const d = distance(l, p);
        if (l.kind !== 'hall' || d >= nearest || s.extinguished.includes(i) || l.room !== chamber(p.x, p.z)?.id) continue;
        nearest = d; index = i;
      }
      if (index >= 0) s.extinguished.push(index);
      s.wind = 33;
      line = index >= 0 ? 'The candles are out. I’ll cover your steps.' : 'Stay in the draft. They’ll barely hear us.';
      break;
    }
    case 'Heaton': {
      const others = s.mates.filter(m => m !== c && distance(m, c) < 15 && sight(m, relative(c, 0, 0, 0, 1.3), s));
      for (const m of others) {
        m.reserve = limit(m.reserve + 0.34);
        m.tired = 0;
      }
      s.player.stamina = 1;
      line = 'Switch positions. Give the others a moment to recover.';
      break;
    }
  }
  field.say(c.name, line, 3.66);
  field.cue(spell.cue, c);
  c.reserve = limit(c.reserve - spell.cost);
  c.tired = 4 + 8 * spell.cost;
  c.gesture = 1.1;
  if (!s.actions.includes(c.name)) s.actions.push(c.name);
  s.casts++;
  if (s.time - s.commandTime <= 6.4) s.combo++;
  s.commandTime = s.time;
}

function focusPoint(s: Squad, c: Cadet): Point {
  if (c.name === 'Imogen') return s.guards.find(g => g.name === c.aim.guard) ?? c.aim.point;
  if (c.name === 'Heaton' || (s.carrying && c.name === 'Rhiannon')) return s.player;
  if (c.name === 'Liam') return c;
  if (c.name === 'Quinn' && distance(s.player, c.aim.point) < 1) {
    const g = closestGuard(s, s.player, 18);
    if (g) {
      const across = relative(g, g.yaw, 3.6);
      if (openFloor(across.x, across.z, s.leaves)) c.aim.point = spot(across.x, across.z);
    }
  }
  return c.aim.point;
}

function perform(s: Squad, c: Cadet, field: Field, dt: number) {
  const p = focusPoint(s, c);
  const { reach, time } = intel[c.name];
  const remote = c.name === 'Quinn';
  const object = c.aim.file || c.aim.pin != null || c.aim.map || c.aim.door;
  const view = object ? p : relative(p, 0, 0, 0, 1.4);
  const clear = remote ? chamber(p.x, p.z)?.zone !== 'private' ||
    s.insights.includes(chamber(p.x, p.z)!.id) || sight(c, view, s) : sight(c, view, s, c.aim.door);
  if ((!clear || distance(c, p) > reach) && c.name !== 'Liam') {
    c.focus = 0;
    // A latch belongs to two rooms. Approach the side Violet marked,
    // keeping the actual fitting as the target for reach and line of sight.
    let approach = p;
    if (c.aim.door && (c.name === 'Sawyer' || c.name === 'Nadine' || c.name === 'Ridoc')) {
      const o = byDoor[c.aim.door];
      const side = pushSide(distance(o, s.player) < 3.2 ? s.player : c, o);
      approach = spot(o.x + (o.side ? -0.87 * side : 0.23), o.z + (o.side ? 0.23 : 0.87 * side));
    }
    const stopped = travel(c, approach, c.name === 'Imogen' ? 6.57 : 3.33, dt, field, { quiet: true, stopAt: 0.52, leader: s.player });
    if (stopped && !clear) c.blocked = true;
    return;
  }
  stop(c);
  if (p !== c) face(c, p, dt);
  if (c.order === 'stage') return;
  if (c.tired > 0) return;
  c.focus += dt;
  c.gesture = 0.68;
  if (c.focus < time) return;
  power(s, c, field);
  c.focus = 0;
  c.order = c.name === 'Liam' ? 'watch' : 'follow';
  c.aim.point = coords(c);
}

function position(s: Squad, c: Cadet, i: number, dt: number, field: Field, cover: boolean, partner?: Cadet) {
  const player = s.player, follow = c.order === 'follow';
  const gap = distance(player, c);
  const low = player.crouching && gap < 9 && c.order !== 'brace';
  c.crouch = low && c.speed < 2.52;
  const near = i % 2 === 0 ? -1 : 1;
  let target = c.aim.point;
  // Cadets put their backs to the room while working on the pins. A
  // follower who stays there would be caught between the rolling staves.
  const atChart = player.x > 3.25 && player.x < 8.8 && Math.abs(player.z - warMap.z) < 4.65;
  const standClear = atChart && !s.carrying && c.order !== 'brace' && (follow || s.support) &&
    c.x > warMap.x - 2.24 && c.x < 8.8 && Math.abs(c.z - warMap.z) < 2.88;
  if (c.order === 'wait' && !standClear) {
    if (c.speed) stop(c);
    return;
  }
  if (standClear) {
    // Pass around the nearer end if the player is between us and the desk.
    const side = Math.sign(c.z - player.z) || near;
    const alongside = c.x > player.x - 0.21 && Math.abs(c.z - player.z) < 1.32;
    target = alongside ? spot(c.x - 0.45, player.z + side * 2.13) :
      spot(warMap.x - 3.31, warMap.z + side * 1.89);
  } else if (follow && cover) {
    const [post, watch] = posts[c.name];
    // One free cadet stands ready for the second stave. The others
    // keep their posts even if Violet turns around to examine the room.
    const assist = partner === c && atChart && player.x > 6.18;
    target = assist ? spot(5.85, warMap.z + (player.z > warMap.z ? -0.89 : 0.89)) : post;
    const nearPost = distance(c, target) < 1.8 && distance(player, target) < 1.38;
    if (nearPost || travel(c, target, low ? 1.52 : gap > 16 ? 4.73 : 2.43, dt, field, { stopAt: 0.32, quiet: true })) {
      if (nearPost) stop(c);
      face(c, closestGuard(s, c, 10, true) ?? (assist ? warMap : watch), dt, 2.92);
    }
    return;
  } else if (follow) {
    const row = Math.floor(i / 2);
    const offset = relative(player, player.yaw, -1.58 - row * 0.92, (1.17 + 0.16 * row) * near);
    if (atChart && !s.carrying) offset.x = Math.min(offset.x, warMap.x - 2.51);
    const usable = openFloor(offset.x, offset.z, s.leaves, 0.39) &&
      trace(head(player), relative(offset, 0, 0, 0, 1.22), s.leaves) > 0.98;
    target = usable ? spot(offset.x, offset.z) : coords(player);
    if (gap < 1.64 + row * 0.54 && sight(c, head(player), s)) {
      stop(c);
      face(c, player, dt, 2.38);
      return;
    }
  }
  const pace = low && gap < 6 ? 1.44 : (follow && gap > 7 || player.speed > 3.6) ? 5.35 : 2.81;
  const arrived = travel(c, target, pace, dt, field, {
    stopAt: follow ? 0.85 : 0.62, quiet: low || gap < 8, leader: follow ? undefined : player
  });
  if (arrived && c.order === 'move') c.order = 'wait';
  if (!follow && arrived) {
    if (c.order === 'watch') {
      const g = closestGuard(s, c, c.name === 'Liam' ? 42 : 18, true);
      if (g) {
        face(c, g, dt);
        s.markedGuards[g.name] = s.time + 4;
        if (c.notice <= 0 && distance(g, player) < 14 && distance(c, player) < 44) {
          c.notice = 26;
          field.say(c.name, g.mode === 'chase' ? 'He’s coming after you!' : 'Sentry on the move. Stay out of the light.', 2.3);
        }
      } else c.yaw += dt * Math.cos(s.time * 0.42);
    } else face(c, player, dt);
  }
}

export function coordinate(s: Squad, dt: number, field: Field) {
  s.wind = Math.max(0, s.wind - dt);
  s.assist = Math.max(0, s.assist - dt);
  if (s.decoy) {
    s.decoy.life -= dt;
    if (s.decoy.life < 0) s.decoy = null;
  }
  const cover = s.plan.set && coverStudy(s);
  const partner = cover && s.player.x > 6.18 ? bearer(s) : undefined;
  for (const [i, c] of s.mates.entries()) {
    c.nod = Math.max(0, c.nod - dt);
    c.gesture = Math.max(0, c.gesture - dt);
    c.tired = Math.max(0, c.tired - dt);
    c.notice = Math.max(0, c.notice - dt);
    if (s.plan.set && !(c.name === 'Quinn' && s.decoy)) {
      if (c.order === 'cast' || c.order === 'stage') perform(s, c, field, dt);
      else {
        c.reserve = limit(c.reserve + (c.order === 'wait' ? 0.016 : 0.008) * dt * (s.difficulty === 'expert' ? 0.74 : 1));
        position(s, c, i, dt, field, cover, partner);
      }
      if (c.blocked && !c.status && c.order !== 'wait') {
        c.status = 'Cut off';
        if (c.order === 'cast' || c.order === 'stage') field.say(c.name, 'I can’t reach that. Open a way through.');
      } else if (!c.blocked) c.status = '';
      avoid(c, s.mates, s.leaves, dt, 0.81);
      avoid(c, s.guards, s.leaves, dt, 1.1);
    } else {
      stop(c);
      face(c, s.player, dt);
    }
    // At a 2 m threshold, a full arm's length on each side would
    // keep a cadet on an errand from ever passing a stationary player.
    const passing = (c.order === 'cast' || c.order === 'stage' || c.order === 'move' || c.order === 'watch') &&
      c.speed > 0 && distance(c, s.player) < 1.6 &&
      doors.some(door => Math.abs(s.leaves[door.id].open) > 0.78 && distance(c, door) < 1.7);
    avoid(c, [s.player], s.leaves, dt, !s.plan.set ? 0.75 : passing ? 0.7 : 1.23);
  }
}
