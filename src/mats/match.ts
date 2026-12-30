import type { Cue } from '../audio/types';
import type { Input, Setup } from '../contracts';

export const bouts = [
  { rider: 1, base: 6, wing: 'First Wing', style: 'Pressure', falls: 4, time: 140,
    title: 'Hold the circle', advice: 'Circle away from the chalk. Strike as she turns.' },
  { rider: 2, base: 7, wing: 'Third Wing', style: 'Counter', falls: 4, time: 160,
    title: 'Catch the counter', advice: 'Let him miss. He’s slow getting that arm back.' },
  { rider: 3, base: 5, wing: 'First Wing', style: 'Grappling', falls: 4, time: 175,
    title: 'Break the grip', advice: 'Keep his hands off your belt. Step back and brace.' },
  { rider: 10, base: 9, wing: 'Second Wing', style: 'All round', falls: 4, time: 210,
    title: 'The deciding challenge', advice: 'Seventh of twenty-four. Win this and we’re third.' }
] as const;

export type Stage = 'entry' | 'fight' | 'tie' | 'throw' | 'pin' | 'rise' | 'award' | 'done';
export type Move = 'strike' | 'heavy' | 'grapple' | 'evade';
export type Finish = 'Push out' | 'Knockdown' | 'Takedown' | 'Leg lock' | 'Decision';
export type Side = 0 | 1;
export type Controls = Pick<Input, 'x' | 'y'> & { guard: boolean; hold: boolean; move?: Move };
export type CueListener = (name: Cue, who?: Side, intensity?: number) => void;

export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const damp = (x: number, goal: number, k: number, dt: number) => mix(x, goal, 1 - Math.exp(-dt * k));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const other = (side: Side): Side => side === 0 ? 1 : 0;

export function contender(side: Side, round = 0) {
  const yaw = Math.PI * side + [0.36, 1.71, -1.19, -0.29][round];
  return {
    side, x: -Math.sin(yaw) * 1.64, z: Math.cos(yaw) * 1.64, vx: 0, vz: 0, yaw, gait: 0,
    stamina: 100, balance: 100, guard: 0, guarding: 0, rest: 10, steady: 10,
    counter: 0, stunned: 0, recoil: 0, impact: 0, stagger: 0, opened: 0,
    move: null as Move | null, age: 0, wind: 0, duration: 0, contact: false, blocked: false, riposte: false,
    aim: yaw, lateral: 0, advance: 0, hand: -1, serial: 0,
    falls: 0, touches: 0, counters: 0, throws: 0, parries: 0, dodges: 0
  };
}

export type Fighter = ReturnType<typeof contender>;
export const range = (a: Fighter, b: Fighter) => Math.hypot(a.x - b.x, a.z - b.z);
export const face = (a: Fighter, b: Fighter) => Math.atan2(b.x - a.x, a.z - b.z);
export const radius = (a: Fighter) => Math.hypot(a.x, a.z);

export function freshMind() {
  return {
    decide: 0, lead: 0.9, circle: 1, prefer: 1.12, plan: 0, guard: 0,
    read: 0, serial: -1, last: null as Move | null, repeats: 0, pressure: 0, answer: 0,
    confidence: 0, retreat: 0
  };
}

export function freshHold() {
  return {
    attacker: 0 as Side, turn: 1, leverage: 0.5, x: 0, z: 0, yaw: 0, strain: 0,
    opening: 0, initialDistance: 0.61
  };
}

export function match(setup: Setup, simple = true) {
  const challenge = setup.mode === 'challenge';
  const level = challenge ? 2 : setup.difficulty === 'guided' ? 0 : setup.difficulty === 'expert' ? 2 : 1;
  return {
    revision: 1, seed: setup.seed >>> 0, challenge, level, practice: setup.mode === 'practice', chosen: setup.rider,
    simple, bout: 0, phase: 'entry' as Stage, age: 0, clock: 0, elapsed: 0, active: 0,
    players: [contender(0), contender(1)] as [Fighter, Fighter],
    mind: freshMind(), hold: freshHold(), pending: null as Move | null, buffered: 0, guardTap: 0,
    crowd: 0.24, cheers: 0, leader: 0 as Side, finish: null as Finish | null, riseFrom: 'fight' as Stage,
    message: '', duration: 0,
    results: [] as { winner: Side; finish: Finish; us: number; them: number; seconds: number }[],
    record: { touches: 0, counters: 0, throws: 0, parries: 0, dodges: 0, escapes: 0, pins: 0 },
    checkpoints: 0
  };
}

export type Match = ReturnType<typeof match>;
export const counterTime = 1.15;

// Simple sparring keeps a longer warning on every difficulty. Expert
// rivals are much harder to beat by trading hits through the warning.
export const assistance = [
  { warning: 0.55, skillReduction: 1.55, power: 2.2, glancing: 0.91, exposed: 1 },
  { warning: 0.38, skillReduction: 1, power: 1.78, glancing: 0.62, exposed: 1.45 },
  { warning: 0.24, skillReduction: 0.18, power: 1.14, glancing: 0.42, exposed: 1.95 }
];

export function canFinish(s: Match) {
  return s.bout >= 2 && s.players[1].balance < 38;
}

export function setSparring(s: Match, simple: boolean) {
  if (s.simple === simple) return;
  s.simple = simple;
  s.pending = null;
  s.buffered = s.guardTap = 0;
}

export function startMatch(setup: Setup, simple?: boolean): Match {
  const source = setup.restored as Match | undefined;
  if (source?.revision !== 1 || !bouts[source.bout] || !Array.isArray(source.players) || source.players.length !== 2 ||
      !source.players.every(p => p && [p.x, p.z, p.stamina, p.balance, p.yaw].every(Number.isFinite)) ||
      !Number.isFinite(source.elapsed) || !source.mind || !source.hold || !source.record || !source.results ||
      !['entry', 'fight', 'tie', 'throw', 'pin', 'rise', 'award', 'done'].includes(source.phase)) return match(setup, simple);
  const s = structuredClone(source);
  setSparring(s, simple ?? s.simple ?? true);
  return s;
}

export function riderFor(s: Match) {
  return s.practice ? s.chosen : bouts[s.bout].rider;
}

export function random(s: Match) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}

export function change(s: Match, phase: Stage) {
  s.phase = phase;
  s.age = 0;
  s.pending = null;
  s.buffered = s.guardTap = 0;
}

export function call(s: Match, message: string, duration = 1.1) {
  s.message = message;
  s.duration = duration;
}

export function burst(s: Match, cue: CueListener, intensity = 0.7) {
  s.crowd = Math.max(s.crowd, intensity);
  if (s.cheers <= 0 || intensity > 0.9) {
    cue(intensity > 0.7 ? 'cheer' : 'gasp', undefined, intensity);
    s.cheers = 1 + random(s) * 1.1;
  }
}

export function clearMove(f: Fighter) {
  f.move = null;
  f.stunned = 0;
  f.counter = 0;
  f.riposte = false;
  f.guard = 0;
  f.guarding = 0;
  f.vx = f.vz = 0;
}

export function award(s: Match, winner: Side, finish: Finish, cue: CueListener) {
  const [p, a] = s.players;
  for (const f of s.players) clearMove(f);
  s.leader = winner;
  s.finish = finish;
  s.results.push({ winner, finish, us: p.falls, them: a.falls, seconds: s.clock });
  for (const key of ['touches', 'counters', 'throws', 'parries', 'dodges'] as const) s.record[key] += p[key];
  change(s, 'award');
  cue('bell');
  burst(s, cue, winner === 0 ? 1 : 0.78);
}

export function newBout(s: Match) {
  s.bout++;
  s.players = [contender(0, s.bout), contender(1, s.bout)];
  s.mind = freshMind();
  s.hold = freshHold();
  s.finish = null;
  s.clock = s.duration = 0;
  s.crowd = 0.23;
  s.checkpoints++;
  change(s, 'entry');
}
