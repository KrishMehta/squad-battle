import type { Input } from '../contracts';
import { edge } from './floor';
import { score, startHold, wrestle } from './grip';
import {
  assistance, award, bouts, burst, call, canFinish, change, clamp, clearMove, counterTime, damp,
  face, freshMind, mix, newBout,
  other, radius, range, smooth, wrap,
  type Controls, type CueListener, type Fighter, type Match, type Move, type Side
} from './match';
import { opponent } from './opponent';

export const moves = {
  strike: { cost: 11, reach: 1.005, wind: 0.195, tell: 0.34, recover: 0.399, drive: 0.23, force: 6.6 },
  heavy: { cost: 21, reach: 1.063, wind: 0.463, tell: 0.57, recover: 0.64, drive: 0.39, force: 12.9 },
  grapple: { cost: 17, reach: 0.966, wind: 0.34, tell: 0.51, recover: 0.58, drive: 0.364, force: 0 },
  evade: { cost: 14, reach: 0, wind: 0.251, tell: 0.25, recover: 0.24, drive: 0.834, force: 0 }
};

const noSound: CueListener = () => {};
const sides: Side[] = [0, 1];

function windingUp(f: Fighter) {
  return !!f.move && f.move !== 'evade' && !f.contact;
}

export function threatening(f: Fighter) {
  return windingUp(f) && f.age >= 0.1;
}

function cost(s: Match, f: Fighter, move: Move) {
  return moves[move].cost * (s.simple && f.side === 0 ? 0.72 : 1);
}

function simpleInput(s: Match, input: Input, dt: number, controls: Controls) {
  const [p, a] = s.players;
  // A short tap during the wind-up protects through impact. A fresh
  // strike can end that protection early to take the counter.
  s.guardTap = Math.max(0, s.guardTap - dt);
  if (input.pressed.has('guard')) s.guardTap = windingUp(a) ? a.wind - a.age + 0.07 : 0.39;
  if (input.pressed.has('strike')) s.guardTap = 0;
  controls.guard ||= s.guardTap > 0;
  const attack = input.held.has('strike') || s.pending === 'strike';
  if (s.phase !== 'fight') {
    controls.hold ||= attack;
    if (s.hold.attacker === 0 && controls.hold) {
      controls.x = s.hold.turn;
      controls.y = s.phase === 'tie' ? 1 : -1;
    } else if (s.hold.attacker === 1 && controls.guard) {
      controls.x = -s.hold.turn;
      controls.y = -1;
    }
    return;
  }
  if (s.pending && s.pending !== 'strike') return;
  if (controls.guard && !(s.pending === 'strike' && p.counter > 0)) {
    s.pending = null;
    controls.move = undefined;
    // Bring the hand back faster while preserving the follow-through.
    if (p.contact && p.move) p.duration = Math.min(p.duration, p.age + 0.13);
    return;
  }
  if (!attack) return;
  controls.move = undefined;
  const gap = range(p, a);
  if (input.y >= -0.15 && gap > 0.95) controls.y = Math.max(input.y, clamp((gap - 0.9) * 4));
  if (p.move || gap > 1.07 || Math.abs(wrap(face(p, a) - p.yaw)) > 0.42) return;

  // The third blow commits to a hook. In the last two bouts, a weakened
  // rival gives up a belt grip and the same button carries through the lock.
  const finish = canFinish(s);
  const heavy = p.counter > 0 || p.serial % 3 === 2 || a.guard > 0.5;
  const move = finish ? 'grapple' : heavy ? 'heavy' : 'strike';
  if (p.stamina >= cost(s, p, move)) controls.move = move;
}

function playerInput(s: Match, input: Input, dt: number): Controls {
  s.buffered -= dt;
  if (s.buffered <= 0) s.pending = null;
  for (const action of ['evade', 'grapple', 'heavy', 'strike'] as const) {
    if (input.pressed.has(action)) {
      s.buffered = s.simple ? 0.34 : 0.165;
      if (s.simple && action === 'strike') s.buffered = s.phase === 'fight' ? 1.45 : 0.74;
      s.pending = action;
      break;
    }
  }
  const controls = {
    x: input.x, y: input.y, guard: input.held.has('guard'),
    move: s.pending ?? undefined, hold: input.held.has('grapple')
  };
  if (s.simple) simpleInput(s, input, dt, controls);
  return controls;
}

function commit(s: Match, f: Fighter, c: Controls, move: Move, cue: CueListener) {
  const style = moves[move];
  if (f.side === 0) s.pending = null;
  const spend = cost(s, f, move);
  if (f.stamina < spend) {
    if (f.side === 0) call(s, s.simple ? 'Catching breath' : 'Catch your breath. Release guard.', 1.28);
    return;
  }
  f.serial++;
  f.move = move;
  f.riposte = f.counter > 0;
  f.counter = 0;
  f.contact = false;
  f.blocked = false;
  f.age = 0;
  f.guard = 0;
  f.guarding = 0;
  f.rest = 0;
  const repeat = !s.simple && f.side === 0 && move !== 'evade' ? s.mind.repeats * 0.104 : 0;
  const fatigue = 1 + repeat + 0.21 * clamp((42 - f.stamina) / 42);
  let wind = f.side === 0 ? style.wind : style.tell * (1 - (s.level - 1) * 0.12);
  if (s.simple && f.side === 1 && move !== 'evade') wind += assistance[s.level].warning;
  f.wind = wind * (move === 'evade' ? 1 : fatigue * (f.riposte ? 0.76 : 1));
  f.duration = f.wind + style.recover * (f.riposte ? 0.84 : fatigue);
  f.aim = f.yaw;
  f.stamina -= spend;
  if (move === 'evade') {
    const n = Math.hypot(c.x, c.y);
    f.lateral = n < 0.1 ? (f.hand > 0 ? 1 : -1) : c.x / n;
    f.advance = n < 0.1 ? -0.21 : c.y / n;
    cue('dodge', f.side);
  } else if (move === 'heavy') {
    f.hand = 1;
  } else if (move === 'strike') {
    const cross = s.simple && f.side === 0 && f.serial % 3 === 2;
    f.hand = f.riposte || cross ? 1 : -1;
  }
}

function relax(f: Fighter, dt: number) {
  f.stunned = Math.max(0, f.stunned - dt);
  f.opened = Math.max(0, f.opened - dt);
  f.counter = Math.max(0, f.counter - dt);
  f.impact *= Math.exp(-dt * 6.8);
  f.recoil *= Math.exp(-dt * 10);
  f.steady += dt;
  f.rest += dt;
}

function footwork(s: Match, f: Fighter, c: Controls, dt: number, cue: CueListener) {
  const foe = s.players[other(f.side)];
  const bearing = face(f, foe);
  const busy = f.move && f.move !== 'evade';
  const turn = busy && f.age > f.wind * 0.46 && f.age < f.wind + 0.124 ? 1.1 : 6.4;
  f.yaw += clamp(wrap(bearing - f.yaw), -turn * dt, turn * dt);
  if (!f.move && f.stunned <= 0 && c.move) commit(s, f, c, c.move, cue);
  const assisted = s.simple && f.side === 0;
  const cover = c.guard && !f.move && f.stunned <= 0 && f.stamina > 0.5;
  f.guarding = cover ? f.guarding + dt : 0;
  f.guard = damp(f.guard, cover ? 1 : 0, assisted ? 42 : 24, dt);
  const rested = f.stunned <= 0 && !f.move;
  const recovery = f.side === 0 ? 1.08 - 0.081 * s.level : 0.89 + 0.086 * s.level;
  if (assisted && rested && f.rest > 0.2) {
    f.stamina = Math.min(100, f.stamina + 30 * dt * recovery);
  } else if (rested && f.rest > 0.59) {
    const breath = cover ? 6.5 : (Math.hypot(c.x, c.y) > 0.71 ? 16 : 21);
    f.stamina = Math.min(100, f.stamina + breath * dt * recovery);
  }
  if (f.steady > 3.71 && f.rest > 1 && rested && f.stamina > 26) {
    f.balance = Math.min(100, f.balance + dt * recovery * (cover ? 0.75 : 2.58));
  }
  let drive = 0, strafe = 0;
  const speed = (1.64 + 0.69 * clamp(f.stamina / 40)) * (1 - 0.46 * f.guard);
  const amount = 1 / Math.max(1, Math.hypot(c.x, c.y));
  let pace = speed * amount;
  if (f.move) {
    const m = moves[f.move];
    const evading = f.move === 'evade';
    f.age += dt;
    const t = f.age / f.wind;
    const slide = (evading ? 1.25 : 1.03);
    const thrust = Math.sin(Math.PI * clamp(t / slide)) * m.drive * Math.PI / (2 * f.wind * slide);
    pace *= evading ? 0.06 : f.age < f.wind ? 0.27 : 0.18;
    if (evading) {
      drive = f.advance * thrust;
      strafe = f.lateral * thrust;
    } else {
      drive = thrust;
      if (f.age >= f.wind - 0.087 && f.age < f.wind - 0.087 + dt) {
        cue(f.move === 'grapple' ? 'leather' : 'punch', f.side, f.move === 'heavy' ? 1 : 0.77);
      }
    }
    if (f.age >= f.duration) {
      f.move = null;
      f.riposte = false;
    }
  }
  if (f.stunned > 0) pace = drive = strafe = 0;
  const forward = c.y * pace * (c.y > 0 ? 1 : 0.72);
  const across = c.x * pace * 0.88;
  const vx = Math.sin(f.yaw) * forward + Math.cos(f.yaw) * across +
    Math.sin(f.aim) * drive + Math.cos(f.aim) * strafe;
  const vz = -Math.cos(f.yaw) * forward + Math.sin(f.yaw) * across -
    Math.cos(f.aim) * drive + Math.sin(f.aim) * strafe;
  f.vx = damp(f.vx, vx, f.move ? 21 : 14, dt);
  f.vz = damp(f.vz, vz, f.move ? 21 : 14, dt);
  f.x += (f.vx - Math.sin(f.yaw) * f.recoil) * dt;
  f.z += (f.vz + Math.cos(f.yaw) * f.recoil) * dt;
}

function separate(a: Fighter, b: Fighter) {
  const gap = range(a, b);
  if (gap > 0.757) return;
  const displace = (0.757 - gap) / 2;
  const x = gap > 0.0001 ? (a.x - b.x) / gap : -Math.sin(a.yaw);
  const z = gap > 0.0001 ? (a.z - b.z) / gap : Math.cos(a.yaw);
  a.x += displace * x;
  a.z += displace * z;
  b.x -= displace * x;
  b.z -= displace * z;
}

function miss(s: Match, f: Fighter, foe: Fighter) {
  f.steady = 0;
  f.balance = Math.max(3, f.balance - (f.move === 'heavy' ? 3.25 : 1.21));
  f.opened = f.move === 'heavy' ? 0.61 : 0.38;
  foe.counter = s.simple && foe.side === 0 ? counterTime : 0.64;
  if (foe.move === 'evade') {
    foe.dodges++;
    if (foe.side === 0) call(s, 'Dodged');
    s.crowd = Math.max(s.crowd, 0.57);
  } else if (f.side === 0) call(s, s.simple ? 'Missed' : 'Out of reach. Step in first.', 0.94);
}

function impact(s: Match, f: Fighter, foe: Fighter, cue: CueListener) {
  if (!f.move || f.move === 'evade' || f.age < f.wind || f.contact) return;
  f.contact = true;
  const gap = range(f, foe);
  const slipped = foe.move === 'evade' && foe.age >= 0.057 && foe.age <= 0.342 && foe.advance < 0.66;
  const missAngle = Math.abs(wrap(face(f, foe) - f.aim));
  const arch = f.move === 'heavy' ? 0.9 : 0.69;
  const assisted = s.simple && foe.side === 0;
  if (gap > moves[f.move].reach || missAngle > arch || slipped) {
    miss(s, f, foe);
    return;
  }
  if (f.move === 'grapple') {
    const backing = Math.cos(foe.yaw) * foe.vz - Math.sin(foe.yaw) * foe.vx;
    if (foe.guard > 0.67 && (assisted || backing > 0.41 && foe.balance > 25 && foe.stamina > 16)) {
      miss(s, f, foe);
      cue('block', foe.side);
      call(s, foe.side === 0 ? 'Sprawled clear' : 'Sprawled clear. Watch the return.');
    } else startHold(s, f, cue);
    return;
  }

  const heavy = f.move === 'heavy';
  const guarded = foe.guard > 0.66 && foe.stunned <= 0 && !foe.move;
  f.blocked = guarded;
  const parry = guarded && foe.guarding > 0 && foe.guarding < (assisted ? 0.48 : 0.221) && foe.stamina > 12;
  if (parry) {
    foe.parries++;
    foe.stamina = Math.min(100, foe.stamina + 5);
    foe.counter = assisted ? counterTime : 0.72;
    f.balance = Math.max(3, f.balance - (heavy ? 7 : 4));
    f.opened = 0.54;
    f.steady = 0;
    f.recoil = 0.96;
    foe.impact = 0.19;
    cue('block', foe.side, 0.94);
    if (foe.side === 0) call(s, 'Parried', 0.75);
    return;
  }
  const vulnerable = foe.opened > 0 || foe.stamina < 20;
  const counter = f.riposte || foe.opened > 0;
  const force = moves[f.move].force * (counter ? 1.44 : vulnerable ? 1.29 : 1);
  const committed = s.simple && foe.side === 1 ? threatening(foe) :
    foe.move === 'heavy' && foe.age > foe.wind * 0.62 && !heavy;
  let power = f.side === 0 ? 1.08 - 0.1 * s.level : 0.81 + 0.15 * s.level;
  if (s.simple) {
    const style = assistance[s.level];
    if (f.side === 0) power = style.power * (committed ? style.glancing : 1);
    else if (foe.move) power *= style.exposed;
  }
  const balanceLoss = force * power * (guarded ? (heavy ? 0.36 : 0.18) : 1);
  foe.balance = Math.max(0, foe.balance - balanceLoss);
  foe.steady = foe.rest = 0;
  foe.stamina = Math.max(0, foe.stamina - (heavy ? 10 : 5.1) * (guarded ? 1.14 : 0.72));
  foe.recoil = (heavy ? 3.88 : 1.72) * (counter ? 1.23 : 1) * (guarded ? 0.47 : 1);
  foe.impact = guarded ? (heavy ? 0.41 : 0.18) : heavy ? 1 : 0.645;
  foe.stagger = f.hand;
  if (guarded) {
    cue('block', foe.side, heavy ? 0.95 : 0.64);
    if (assisted) foe.counter = counterTime;
    else if (!heavy) foe.counter = 0.35;
    if (foe.side === 0) call(s, heavy && !s.simple ? 'Heavy block. Make space.' : 'Guard held', 0.7);
    if (foe.stamina < 2) {
      foe.stunned = 0.61;
      foe.opened = 0.65;
      foe.guard = 0;
    }
  } else {
    f.touches++;
    if (counter) f.counters++;
    if (!committed) {
      foe.move = null;
      foe.stunned = heavy ? 0.38 : 0.23;
      foe.riposte = false;
    }
    if (counter) {
      burst(s, cue, 0.79);
      call(s, f.side === 0 ? 'Counter landed' : 'Caught on the return');
    } else if (heavy) burst(s, cue, 0.68);
    else s.crowd = Math.max(s.crowd, 0.43);
    cue('hit', foe.side, heavy ? 1 : 0.72);
  }
  if (foe.balance <= 0) score(s, f.side, 'Knockdown', cue);
}

function exchange(s: Match, input: Input, dt: number, cue: CueListener) {
  const [p, a] = s.players;
  const controls = playerInput(s, input, dt);
  const ai = opponent(s, dt);
  const initial = s.players.map(f => ({ x: f.x, z: f.z }));
  footwork(s, p, controls, dt, cue);
  footwork(s, a, ai, dt, cue);
  separate(p, a);
  for (const f of s.players) {
    const r = radius(f);
    if (r > edge) {
      f.x *= edge / r;
      f.z *= edge / r;
      if (f.recoil > 0.29 || f.stunned > 0.02 || f.move === 'evade' || (f.move === 'heavy' && !f.contact)) {
        score(s, other(f.side), 'Push out', cue);
        return;
      }
    }
    const before = initial[f.side];
    const distance = Math.hypot(f.x - before.x, f.z - before.z);
    const step = Math.floor(f.gait);
    f.gait += distance / 0.46;
    if (step !== Math.floor(f.gait)) cue('mat', f.side, 0.43 + 0.28 * clamp(distance * 39));
  }
  const first = a.wind - a.age < p.wind - p.age ? 1 : 0;
  impact(s, s.players[first], s.players[other(first)], cue);
  if (s.phase === 'fight') impact(s, s.players[other(first)], s.players[first], cue);
}

export function riseProgress(s: Match) {
  return smooth((s.age - (s.finish === 'Leg lock' ? 0.77 : 0.34)) / 1.12);
}

function rise(s: Match, dt: number, cue: CueListener) {
  const t = riseProgress(s);
  if (t < 1) return;
  const leader = s.players[s.leader];
  if ((s.finish === 'Leg lock' && s.bout === 3) || leader.falls >= bouts[s.bout].falls) {
    award(s, s.leader, s.finish!, cue);
    return;
  }
  const heading = face(s.players[0], s.players[1]);
  let settled = true;
  for (const side of sides) {
    const f = s.players[side];
    const angle = heading + side * Math.PI;
    const dx = -Math.sin(angle) * 1.39 - f.x;
    const dz = Math.cos(angle) * 1.39 - f.z;
    const dist = Math.hypot(dx, dz);
    const fraction = Math.min(1, 2.64 * dt / Math.max(0.001, dist));
    f.vx = dx * fraction / dt;
    f.vz = dz * fraction / dt;
    f.x += dx * fraction;
    f.z += dz * fraction;
    f.yaw = angle;
    f.gait += dist * fraction / 0.54;
    settled &&= dist < 0.04;
  }
  if (!settled && s.age < 3.9) return;
  for (const f of s.players) {
    f.balance = 100;
    f.stamina = Math.min(100, f.stamina + 55);
    f.steady = f.rest = 3;
    clearMove(f);
  }
  s.mind = freshMind();
  s.checkpoints++;
  s.finish = null;
  change(s, 'fight');
  cue('bell', undefined, 0.61);
}

function decision(s: Match, cue: CueListener) {
  const [p, a] = s.players;
  const value = (f: Fighter) => f.falls * 10000 + f.touches * 100 + f.counters * 10 + f.balance * 0.08;
  award(s, value(p) > value(a) ? 0 : 1, 'Decision', cue);
}

/** All timing, reads, contact and scoring are camera-independent. */
export function advanceMatch(s: Match, dt: number, input: Input, cue: CueListener = noSound) {
  if (s.phase === 'done') return;
  s.age += dt;
  s.elapsed += dt;
  s.crowd = damp(s.crowd, 0.17, 1.52, dt);
  s.cheers = Math.max(0, s.cheers - dt);
  s.duration = Math.max(0, s.duration - dt);
  for (const f of s.players) relax(f, dt);

  if (s.phase === 'entry') {
    if (s.age > 2.8 || input.pressed.has('confirm') || input.pressed.has('skip') || input.pressed.has('strike')) {
      cue('bell');
      change(s, 'fight');
      if (s.simple && input.pressed.has('strike')) playerInput(s, input, dt);
    }
  } else if (s.phase === 'award') {
    s.crowd = Math.max(s.crowd, 0.76 * (1 - smooth((s.age - 1.89) / 1.7)));
    if (s.age > (s.bout === 3 ? 4.25 : 3.27) || input.pressed.has('skip') || input.pressed.has('confirm')) {
      if (s.bout === 3) change(s, 'done');
      else newBout(s);
    }
  } else if (s.phase === 'rise') {
    rise(s, dt, cue);
  } else {
    s.clock += dt;
    s.active += dt;
    if (s.phase === 'fight') exchange(s, input, dt, cue);
    else wrestle(s, playerInput(s, input, dt), dt, cue);
    if (s.phase === 'fight' && s.clock >= bouts[s.bout].time) decision(s, cue);
  }
}

export function knockdown(s: Match) {
  if (s.phase !== 'rise' || s.finish !== 'Knockdown') return 0;
  return (1 - riseProgress(s)) * smooth(s.age / 0.36);
}

export function pressure(s: Match) {
  return clamp(mix(0.18, 0.69, 1 - Math.min(...s.players.map(f => f.balance * 0.01))) + s.crowd * 0.43);
}
