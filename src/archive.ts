import type { Difficulty, Leg, Mode, Outcome, Preferences } from './contracts';
import { guides, legs, modes, orderBoard, type Run } from './campaign';
import type { Operation } from './heist/state';
import { presets } from './rider/pose';

export const namespace = 'squad-battle.v1';
export interface Options {
  views: Record<Leg, boolean>;
  quality: number;
  adaptive: boolean;
  nightLift: number;
  sensitivity: number;
  padSpeed: number;
  touchSpeed: number;
  fov: number;
  bob: number;
  shake: number;
  blur: number;
  reduced: boolean;
  horizon: number;
  distance: number;
  shoulder: number;
  recenter: boolean;
  invert: boolean;
  immersive: boolean;
  tutorials: boolean;
  simpleMats: boolean;
  read: boolean;
  difficulty: Difficulty;
  music: number;
  effects: number;
  ambience: number;
  master: number;
  muted: boolean;
}
export const defaults = (base: Preferences): Options => ({
  views: { race: false, mats: false, heist: true }, quality: base.quality, adaptive: true, nightLift: 0, sensitivity: 1,
  padSpeed: 1, touchSpeed: 1, fov: base.fov, bob: base.bob, shake: base.shake, blur: 0,
  reduced: base.reduced, horizon: base.horizon, distance: 1, shoulder: 1, recenter: true, invert: false,
  immersive: false, tutorials: true, simpleMats: true, read: false, difficulty: 'standard',
  music: 0.7, effects: 0.9, ambience: 0.74, master: 0.88, muted: false
});
interface Attempt {
  leg: Leg;
  mode: Mode;
  difficulty: Difficulty;
  rider: number;
  won: boolean;
  seconds: number;
  rank?: number;
  stats?: [string, string][];
}
interface Book {
  options: Options;
  slots: Partial<Record<Mode, Run>>;
  last?: Mode;
  best: Partial<Record<Mode, Attempt>>;
  history: Attempt[];
}

// Use the same bounds as the sliders. Ignore invalid fields independently.
const ranges: Record<string, [number, number]> = {
  fov: [52, 88], distance: [0.7, 1.5], sensitivity: [0.2, 2.6], padSpeed: [0.25, 2.5], touchSpeed: [0.2, 2.5]
};
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const keyOf = (table: object, key: unknown) => typeof key === 'string' && Object.hasOwn(table, key);
const rider = (n: number) => Number.isInteger(n) && n >= 0 && n < presets.length;
const elapsed = (n: number) => Number.isFinite(n) && n >= 0;

function validSetting(key: string, value: unknown) {
  if (key === 'difficulty') return keyOf(guides, value);
  if (typeof value !== 'number') return typeof value === 'boolean';
  if (key === 'quality') return Number.isInteger(value) && value >= 0 && value <= 3;
  if (key === 'shoulder') return value === -1 || value === 1;
  const [min, max] = ranges[key] ?? [0, 1];
  return value >= min && value <= max;
}

function validScore(result: Outcome | Attempt) {
  return object(result) && typeof result.won === 'boolean' && elapsed(result.seconds) &&
    (result.rank === undefined || Number.isInteger(result.rank) && result.rank >= 1 && result.rank <= 24) &&
    (result.stats === undefined || Array.isArray(result.stats) && result.stats.every(row =>
      Array.isArray(row) && row.length === 2 && row.every(v => typeof v === 'string')));
}

function validAttempt(item: Attempt) {
  return validScore(item) && keyOf(modes, item.mode) && legs.includes(item.leg) &&
    keyOf(guides, item.difficulty) && rider(item.rider);
}

// Check the structures used on resume without loading the activity modules
// on the title screen. Leave version migrations to the individual stages.
function usableSnapshot(value: unknown, run: Run) {
  if (!object(value)) return false;
  if (run.leg === 'race' && ('f' in value || 'gate' in value)) {
    return object(value.f) && value.f.index === run.rider && typeof value.gate === 'number' &&
      Number.isInteger(value.gate) && value.gate >= 1 && Number.isFinite(value.time);
  }
  if (run.leg === 'mats' && value.revision === 1) {
    return value.chosen === run.rider && Number.isInteger(value.bout) && Array.isArray(value.results) &&
      value.results.every(r => r?.winner === 0 || r?.winner === 1) &&
      Array.isArray(value.players) && value.players.length === 2 && value.players.every(object);
  }
  if (run.leg !== 'heist') return true;
  const s = value as unknown as Operation;
  if (s.schema !== 1 || s.mode !== run.mode || !elapsed(s.time) || !elapsed(s.elapsed)) return false;
  const p = s.player;
  if (!object(p) || ![p.x, p.y, p.z, p.yaw, p.pitch].every(Number.isFinite)) return false;
  if (![s.line, s.plan, s.command, s.wards, s.markedGuards, s.slack].every(object)) return false;
  if (![s.items, s.read, s.prizes, s.insights, s.whispers, s.actions, s.opened, s.trace, s.engaged,
    s.extinguished, s.proof].every(Array.isArray)) return false;

  // The v1 map has twenty swinging doors and nine companions.
  if (!object(s.leaves) || Object.keys(s.leaves).length < 20 ||
      !Object.values(s.leaves).every(d => object(d) && Number.isFinite(d.open))) return false;
  const dial = (values: number[]) => Array.isArray(values) && values.length === 3 &&
    values.every(n => Number.isInteger(n) && n >= 0 && n < 12);
  const ring = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2;
  if (!Object.values(s.slack).every(ring) || !Object.values(s.wards).every(w =>
    w && dial(w.ticks) && dial(w.targets) && ring(w.ring) && ring(w.help) && w.ring >= w.help)) return false;
  if (s.page === 'ward' && !['office', 'private', 'cloak'].includes(s.ward)) return false;
  const actor = (a: Operation['mates'][number] | Operation['guards'][number]) =>
    object(a) && typeof a.name === 'string' && Array.isArray(a.path) && [a.x, a.y, a.z, a.yaw].every(Number.isFinite);
  if (!Array.isArray(s.mates) || s.mates.length !== 9 || !s.mates.every(c => actor(c) && object(c.aim))) return false;
  if (!Array.isArray(s.guards) || !s.guards.length || !s.guards.every(g => actor(g) && Array.isArray(g.patrol) &&
      Number.isInteger(g.waypoint) && object(g.patrol[g.waypoint]) && Array.isArray(g.memory))) return false;
  const lamp = s.shutters;
  if (lamp != null && (!object(lamp) || !['chart', 'signal', 'now'].includes(lamp.trigger) ||
      !['idle', 'armed', 'dark', 'spent'].includes(lamp.phase) || !elapsed(lamp.until) ||
      !Array.isArray(lamp.rows) || lamp.rows.length !== 3 ||
      !lamp.rows.every(i => Number.isInteger(i) && i >= -1 && i <= 2) ||
      !Array.isArray(lamp.shaded) || !lamp.shaded.every(i => Number.isInteger(i) && s.extinguished.includes(i)))) return false;
  const q = s.recon;
  return q == null || object(q) &&
    [q.consulted, q.watched, q.taken, q.offset, q.documents, q.proven, q.witnesses].every(Array.isArray);
}

// Keep one fallback per phase. A raid can reach a new checkpoint with
// seconds on the clock or a sentry in pursuit.
function earlierMarks(run: Run, marks: unknown) {
  const previous: Operation[] = [];
  if (run.leg !== 'heist' || !Array.isArray(marks)) return previous;
  const latest = run.checkpoint as Operation | undefined;
  const stages = ['scout', 'infiltration', 'study', 'escape'];
  let before = latest ? stages.indexOf(latest.stage) : stages.length - 1;
  for (const mark of marks) {
    const index = stages.indexOf(mark?.stage);
    if (index < 0 || index >= before || mark.seed !== run.seed || mark.difficulty !== run.difficulty ||
        mark.won != null || !elapsed(mark.limit) || mark.time >= mark.limit || !usableSnapshot(mark, run)) continue;
    previous.push(mark);
    before = index;
  }
  return previous;
}

function validRun(run: Run) {
  if (!legs.includes(run.leg) || !rider(run.rider) || !keyOf(guides, run.difficulty) ||
      !Number.isSafeInteger(run.seed) || run.seed < 0 || !object(run.events) || !Array.isArray(run.standings) ||
      run.finished !== undefined && typeof run.finished !== 'boolean') return false;
  for (const [leg, result] of Object.entries(run.events)) {
    if (!legs.includes(leg as Leg) || !validScore(result) ||
        typeof result.title !== 'string' || typeof result.description !== 'string') return false;
    // orderBoard reads the first statistic as a count of mat victories.
    if (leg === 'mats' && result.stats && !/^[0-4](?: |$)/.test(result.stats[0]?.[1] ?? '')) return false;
  }
  return true;
}

export class Archive {
  book: Book;
  failed = false;
  limited = false;
  constructor(base: Preferences, private readonly disk: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.book = { options: defaults(base), slots: {}, best: {}, history: [] };
    if (!disk) { this.failed = true; return; }
    try {
      const raw = disk.getItem(namespace);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!object(data)) { this.failed = true; return; }
      const saved = object(data.options) ? data.options : {};
      const settings = this.book.options;
      for (const [key, value] of Object.entries(settings)) {
        const v = saved[key];
        if (key === 'views') {
          if (object(v)) for (const leg of legs) if (typeof v[leg] === 'boolean') settings.views[leg] = v[leg];
        } else if (typeof value === typeof v && validSetting(key, v)) {
          Object.assign(settings, { [key]: v });
        }
      }
      if (Array.isArray(data.history)) this.book.history = data.history.filter(validAttempt).slice(0, 60);
      const slots = object(data.slots) ? data.slots : {};
      const best = object(data.best) ? data.best : {};
      for (const mode of Object.keys(modes) as Mode[]) {
        const run = slots[mode] as Run | undefined;
        if (run?.mode === mode && validRun(run)) {
          // Standings are derived from the results, including on a restart.
          if (run.standings.length || Object.keys(run.events).length) run.standings = orderBoard(run);
          if (!usableSnapshot(run.checkpoint, run)) delete run.checkpoint;
          const earlier = earlierMarks(run, run.earlier);
          if (!run.checkpoint && earlier.length) run.checkpoint = earlier.shift();
          if (earlier.length) run.earlier = earlier;
          else delete run.earlier;
          if (!usableSnapshot(run.resume, run)) {
            if (run.checkpoint) run.resume = structuredClone(run.checkpoint);
            else delete run.resume;
          }
          this.book.slots[mode] = run;
          if (data.last === mode) this.book.last = mode;
        }
        const record = best[mode] as Attempt | undefined;
        if (record?.mode === mode && validAttempt(record) && record.won && record.leg === 'heist') {
          this.book.best[mode] = record;
        }
      }
    } catch {
      this.failed = true;
    }
  }

  write() {
    if (!this.disk) return;
    try {
      this.disk.setItem(namespace, JSON.stringify(this.book));
      this.limited = this.failed = false;
    } catch (error) {
      this.failed = true;
      if (!(error instanceof Error) || error.name !== 'QuotaExceededError') return;
      // Leave other games alone. Drop just the optional history from this
      // write and keep it available in memory for the rest of the session.
      try {
        this.disk.setItem(namespace, JSON.stringify(this.book, (key, value) => key === 'earlier' ? undefined : value));
        this.limited = true;
        this.failed = false;
      } catch { /* Play can continue without persistent storage. */ }
    }
  }

  put(run: Run, save?: unknown, checkpoint = false) {
    if (save != null) run.resume = save;
    if (checkpoint) {
      const last = run.checkpoint;
      run.checkpoint = structuredClone(save);
      if (last && run.leg === 'heist') {
        const marks = earlierMarks(run, [last, ...(run.earlier ?? [])]);
        if (marks.length) run.earlier = marks;
        else delete run.earlier;
      }
    }
    this.book.last = run.mode;
    this.book.slots[run.mode] = run;
    this.write();
  }

  record(run: Run, result: Outcome) {
    const { mode, leg, rider, difficulty } = run;
    const { won, seconds, rank, stats } = result;
    const record = { mode, leg, rider, difficulty, won, seconds, rank, stats };
    this.book.history.unshift(record);
    this.book.history.length = Math.min(60, this.book.history.length);
    const old = this.book.best[mode];
    if (won && leg === 'heist' && (!old || seconds < old.seconds)) this.book.best[mode] = record;
    this.put(run);
    return won && leg === 'heist' && old !== this.book.best[mode];
  }
}
