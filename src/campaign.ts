import type { Difficulty, Leg, Mode, Outcome } from './contracts';
import type { Operation } from './heist/state';

export const legs: Leg[] = ['race', 'mats', 'heist'];
export const events = { race: 'The Gauntlet Sky Race', mats: 'The Mat Challenges', heist: 'The Tactical Heist' };
export const modes = { story: 'Story', practice: 'Practice', challenge: 'Squad Challenge', trial: 'Time Trial' };
export const guides = { guided: 'Guided', standard: 'Standard', expert: 'Expert' };
export const digits = (n: number) => String(Math.floor(n)).padStart(2, '0');
export const duration = (t: number) => Math.floor(t / 60) + ':' + digits(t % 60);
export const ordinal = (n: number) => n + (n >= 11 && n <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

export interface Run {
  mode: Mode;
  leg: Leg;
  rider: number;
  seed: number;
  difficulty: Difficulty;
  events: Partial<Record<Leg, Outcome>>;
  standings: Standing[];
  resume?: unknown;
  checkpoint?: unknown;
  earlier?: Operation[];
  finished?: boolean;
}
export interface Standing {
  id: number;
  name: string;
  race: number;
  mats: number;
  heist: number;
  score: number;
}
export const second = 19;
const wings = ['I', 'II', 'III', 'IV'];
const groups = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
export const squadTitle = (id: number) => groups[id % 6] + ' Squad · ' + wings[Math.floor(id / 6)];

export function newRun(mode: Mode, leg: Leg, rider: number, difficulty: Difficulty, seed: number): Run {
  return { mode, leg, rider: mode === 'practice' ? rider : 0, seed: mode === 'story' ? 8 : seed,
    difficulty: mode === 'challenge' ? 'expert' : mode === 'trial' ? 'standard' : difficulty, events: {}, standings: [] };
}

export const continuous = (run: Run) => run.mode === 'story' || run.mode === 'challenge';

export function orderBoard(run: Run, bout = -1, victories = 0) {
  const { race, mats, heist } = run.events;
  const rank = race?.rank ?? 24;
  const team = Array.from({ length: 24 }, (_, id) => id).filter(id => id !== second);
  // Give every rival the same place between checkpoints for a given seed.
  team.sort((a, b) => (a * 13 + run.seed) % 29 - (b * 13 + run.seed) % 29);
  const order = team.slice();
  order.splice(rank - 1, 0, second);
  const boutsWon = Number(mats?.stats?.[0][1].split(' ')[0] ?? victories);
  const beforeFinal = Math.min(3, Math.max(0, boutsWon - Number(!!mats?.won)));
  const rounds = mats ? 3 : Math.min(3, Math.max(0, bout));
  const score = (id: number): Standing => {
    const flight = race ? Math.floor(8 * (23 - order.indexOf(id)) / 23) : 0;
    const i = team.indexOf(id);
    // Other sections fight in parallel. The six leading squads finish
    // their preliminary bouts before Liam steps onto the last mat.
    const target = i < 2 ? 59 - 3 * i : i < 6 ? 40 - i : Math.max(flight, 25 - i);
    const sparring = id === second ? Math.round(rounds * 20 / 3) + 2 * beforeFinal + (mats?.won ? 19 : 0) :
      Math.round(rounds * Math.max(0, target - flight) / 3);
    const award = heist && id === (heist.won ? second : 12) ? 60 : 0;
    return { id, name: squadTitle(id), race: flight, mats: sparring, heist: award, score: flight + sparring + award };
  };
  return order.map(score).sort((a, b) => b.score - a.score);
}

export function complete(run: Run, outcome: Outcome) {
  run.events[run.leg] = outcome;
  run.standings = orderBoard(run);
  run.finished = !!(run.leg === 'heist' || run.mode === 'practice');
  return run;
}

export function advance(run: Run) {
  const index = legs.indexOf(run.leg);
  if (index === 2 || !continuous(run)) return false;
  run.leg = legs[index + 1];
  run.checkpoint = run.resume = undefined;
  delete run.earlier;
  run.finished = false;
  return true;
}

export function restart(run: Run, checkpoint = false) {
  if (!checkpoint) {
    run.checkpoint = undefined;
    delete run.earlier;
  }
  run.resume = run.checkpoint;
  run.finished = false;
  delete run.events[run.leg];
  run.standings = orderBoard(run);
}

export function rewind(run: Run, index: number) {
  const marks = run.earlier;
  if (run.leg !== 'heist' || !Number.isInteger(index) || !marks?.[index]) return false;
  run.checkpoint = marks[index];
  run.earlier = marks.slice(index + 1);
  restart(run, true);
  return true;
}
