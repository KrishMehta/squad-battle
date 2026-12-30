import {
  burst, call, change, clamp, clearMove, counterTime, damp, face, mix, other, radius, random, range, smooth,
  type Controls, type CueListener, type Fighter, type Finish, type Match, type Side
} from './match';
import { edge } from './floor';

export function startHold(s: Match, attacker: Fighter, cue: CueListener) {
  const defender = s.players[other(attacker.side)];
  const dx = (attacker.x + defender.x) * 0.5, dz = (attacker.z + defender.z) * 0.5;
  s.hold = {
    attacker: attacker.side,
    turn: random(s) < 0.5 ? -1 : 1,
    leverage: clamp(0.425 + (attacker.balance - defender.balance) * 0.0027 + (attacker.riposte ? 0.13 : 0), 0.19, 0.72),
    x: dx, z: dz, yaw: face(attacker, defender), strain: 0, opening: defender.opened,
    initialDistance: range(attacker, defender)
  };
  for (const f of s.players) clearMove(f);
  change(s, 'tie');
  cue('grapple', attacker.side);
  burst(s, cue, 0.51);
}

function place(s: Match, distance: number) {
  const h = s.hold;
  const scale = Math.min(1, (edge - 0.46) / Math.max(0.001, Math.hypot(h.x, h.z)));
  h.x *= scale;
  h.z *= scale;
  for (const f of s.players) {
    f.yaw = h.yaw + (h.attacker === f.side ? 0 : Math.PI);
    f.x = h.x - distance * 0.5 * Math.sin(f.yaw);
    f.z = h.z + distance * 0.5 * Math.cos(f.yaw);
  }
}

export function score(s: Match, winner: Side, finish: Finish, cue: CueListener) {
  s.finish = finish;
  s.leader = winner;
  s.players[winner].falls += (s.bout < 3 && finish === 'Leg lock') ? 2 : 1;
  if (finish === 'Leg lock' && winner === 0) s.record.pins++;
  s.riseFrom = s.phase;
  s.duration = 0;
  change(s, 'rise');
  for (const f of s.players) clearMove(f);
  if (finish === 'Push out') cue('mat', other(winner), 0.88);
  else if (finish === 'Leg lock') cue('pin', winner);
  else cue('hit', other(winner), 0.97);
  burst(s, cue, 0.98);
}

function release(s: Match, cue: CueListener) {
  const h = s.hold;
  if (s.phase === 'pin') {
    // The defender saves the lock but the initial takedown still counts.
    if (h.attacker === 1) s.record.escapes++;
    cue('escape', other(h.attacker));
    score(s, h.attacker, 'Takedown', cue);
    return;
  }
  const a = s.players[h.attacker], d = s.players[other(h.attacker)];
  a.stunned = 0.43;
  a.steady = 0;
  a.balance = Math.max(3, a.balance - 13);
  d.counter = s.simple && d.side === 0 ? counterTime : 0.79;
  a.impact = 0.38;
  a.stagger = h.turn;
  d.stamina = Math.min(100, d.stamina + 8);
  for (const f of s.players) {
    f.vx = -Math.sin(f.yaw) * 1.45;
    f.vz = Math.cos(f.yaw) * 1.45;
  }
  if (d.side === 0) s.record.escapes++;
  call(s, d.side === 0 || s.simple ? 'Grip broken' : 'Grip broken. Draw down their balance.', 1.47);
  cue('escape', d.side);
  burst(s, cue, 0.69);
  change(s, 'fight');
}

function drain(f: Fighter, rate: number, dt: number) {
  f.stamina = Math.max(0, f.stamina - rate * dt);
  f.rest = 0;
  f.steady = 0;
}

/** A sustained contest of footing. Holding the near elbow without driving
 * off the corresponding boot gives the other cadet room to sprawl. */
function tie(s: Match, control: Controls, dt: number, cue: CueListener) {
  const h = s.hold;
  const a = s.players[h.attacker], d = s.players[other(h.attacker)];
  const attack = a.side === 0;
  const fast = s.level - 1;
  const grip = attack ? control.hold : true;
  const tilt = attack ? control.x * h.turn : 0.44 + (s.bout === 2 ? 0.32 : 0) + fast * 0.13;
  const drive = attack ? control.y : 0.51;
  const sprawl = attack ? clamp(d.stamina / 100 + fast * 0.12) : clamp(-control.y);
  const resist = attack ? clamp(0.24 + d.balance * 0.006 + fast * 0.08) : Number(control.guard);
  const push = attack ? 0.2 : clamp(-control.x * h.turn);
  h.strain = damp(h.strain, tilt, 5, dt);
  h.yaw += dt * h.turn * (0.15 + 0.48 * tilt - 0.19 * push) * smooth(s.age / 0.56);
  const force = (0.16 + drive * 0.29 - sprawl * 0.221) * (grip ? 1 : 0);
  h.x += dt * (Math.sin(h.yaw) * force + Math.cos(h.yaw) * h.turn * tilt * 0.13);
  h.z += dt * (-Math.cos(h.yaw) * force + Math.sin(h.yaw) * h.turn * tilt * 0.13);
  place(s, mix(h.initialDistance, 0.59 + 0.034 * Math.cos(s.age * 8.3), smooth(s.age / 0.3)));
  if (s.age <= 0.32) return;
  drain(a, grip ? 6 : 1, dt);
  drain(d, 3 * sprawl + 2.8 * resist, dt);

  const advantage = (a.balance - d.balance) * 0.0034 + (a.stamina - d.stamina) * 0.0019;
  const strength = grip ? 0.13 + 0.21 * tilt + 0.071 * drive + h.opening * 0.21 : -0.92;
  const defence = 0.15 * sprawl + 0.16 * resist + 0.11 * push;
  const risk = attack ? 0.047 + 0.057 * fast + 0.031 * s.bout : -0.012 - 0.057 * fast - 0.009 * s.bout;
  const effort = strength - defence + advantage - risk;
  const driving = s.simple && attack && grip && d.balance < 45;
  const leverage = s.simple && !attack && control.guard ? Math.min(-0.62, effort) :
    driving ? Math.max(0.43, effort) : effort;
  h.leverage = clamp(h.leverage + leverage * dt);
  if (h.leverage <= 0 || (s.age >= 4.35 && h.leverage < 0.72) || (!driving && a.stamina <= 0 && d.stamina > 22)) {
    release(s, cue);
  } else if (h.leverage >= 1 || s.age >= 4.35) {
    h.leverage = 1;
    h.initialDistance = range(a, d);
    change(s, 'throw');
    cue('throw', a.side);
    burst(s, cue, 0.84);
  }
}

/** Transmit the rotation through both bodies and open space for the knee
 * to land. The ending offset is also the beginning of the leg lock. */
function sweep(s: Match, dt: number, cue: CueListener) {
  const h = s.hold;
  const t = clamp(s.age / 0.91);
  h.yaw += dt * Math.sin(Math.PI * t) * 1.32 * h.turn;
  place(s, mix(h.initialDistance, 1.155, smooth((t - 0.12) / 0.88)));
  if (t < 1) return;
  const a = s.players[h.attacker], d = s.players[other(h.attacker)];
  a.throws++;
  d.impact = 0.81;
  d.balance = Math.max(0, d.balance - 14);
  drain(d, 13, 1);
  h.leverage = clamp(0.29 + (a.stamina - d.stamina) * 0.0029, 0.12, 0.72);
  if (s.bout < 2) {
    score(s, a.side, 'Takedown', cue);
    s.riseFrom = 'pin';
    return;
  }
  change(s, 'pin');
  cue('hit', d.side, 0.93);
  burst(s, cue, 0.82);
}

function pin(s: Match, control: Controls, dt: number, cue: CueListener) {
  const h = s.hold;
  const a = s.players[h.attacker], d = s.players[other(h.attacker)];
  const attack = a.side === 0;
  const pull = attack ? clamp(-control.y) : 0.58 + 0.13 * (s.level - 1);
  const brace = attack ? 0.52 + 0.12 * (s.level - 1) : Number(control.guard);
  const slip = attack ? 0.67 : clamp(-control.y);
  const crawl = attack ? clamp(0.68 + 0.1 * (s.level - 1)) : clamp(Math.abs(control.x));
  h.strain = damp(h.strain, pull - slip * 0.4, 6, dt);
  const drag = (slip + crawl) * 0.1 - pull * 0.09;
  h.x += Math.sin(h.yaw) * dt * drag;
  h.z -= Math.cos(h.yaw) * dt * drag;
  place(s, 1.155 - 0.062 * h.strain);
  if (s.age < 0.39) return;
  drain(a, 4.4 + pull * 3, dt);
  drain(d, 3.1 + slip * 2.3, dt);
  const strength = attack && !control.hold ? -1.6 : 0.128 + 0.225 * pull;
  const defence = 0.166 * brace + 0.17 * slip + 0.105 * crawl;
  const advantage = (39 - d.balance) * 0.0061 + (a.stamina - d.stamina) * 0.0017 - (a.stamina < 3 ? 0.28 : 0);
  const effort = strength - defence + advantage;
  const leverage = s.simple && !attack && control.guard ? Math.min(-0.57, effort) :
    s.simple && attack && control.hold && d.balance < 45 ? Math.max(0.46, effort) : effort;
  h.leverage = clamp(h.leverage + leverage * dt);
  const out = radius(d) >= edge - 0.015;
  if (h.leverage <= 0 || out || s.age >= 5.8) release(s, cue);
  else if (h.leverage >= 1) score(s, a.side, 'Leg lock', cue);
}

export function wrestle(s: Match, controls: Controls, dt: number, cue: CueListener) {
  if (s.phase === 'tie') tie(s, controls, dt, cue);
  else if (s.phase === 'throw') sweep(s, dt, cue);
  else pin(s, controls, dt, cue);
}
