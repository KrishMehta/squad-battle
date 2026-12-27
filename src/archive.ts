import type { Difficulty, Leg, Mode, Outcome, Preferences } from './contracts';
import type { Run } from './campaign';
import { legs, modes } from './campaign';

export const namespace = 'squad-battle.v1';
export interface Options {
  views: Record<Leg, boolean>;
  quality: number;
  adaptive: boolean;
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
  read: boolean;
  difficulty: Difficulty;
  music: number;
  effects: number;
  ambience: number;
  master: number;
  muted: boolean;
}
export const defaults = (base: Preferences): Options => ({
  views: { race: false, mats: false, heist: true }, quality: base.quality, adaptive: true, sensitivity: 1,
  padSpeed: 1, touchSpeed: 1, fov: base.fov, bob: base.bob, shake: base.shake, blur: 0,
  reduced: base.reduced, horizon: base.horizon, distance: 1, shoulder: 1, recenter: true, invert: false,
  immersive: false, tutorials: true, read: false, difficulty: 'standard',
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
export class Archive {
  book: Book;
  failed = false;
  constructor(base: Preferences, private readonly disk: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.book = { options: defaults(base), slots: {}, best: {}, history: [] };
    if (!disk) { this.failed = true; return; }
    try {
      const raw = disk.getItem(namespace);
      if (!raw) return;
      const data = JSON.parse(raw);
      const settings = this.book.options;
      for (const [key, value] of Object.entries(settings)) {
        const v = data.options?.[key];
        if (key === 'views') {
          for (const leg of legs) if (typeof v?.[leg] === 'boolean') settings.views[leg] = v[leg];
        } else if (typeof value === typeof v && (typeof v !== 'number' || Number.isFinite(v))) {
          Object.assign(settings, { [key]: v });
        }
      }
      if (Array.isArray(data.history)) this.book.history = data.history.filter((h: Attempt) =>
        h && h.mode in modes && legs.includes(h.leg) && Number.isFinite(h.seconds)).slice(0, 60);
      for (const mode of Object.keys(modes) as Mode[]) {
        const r = data.slots?.[mode];
        if (r?.mode === mode && legs.includes(r.leg) && Array.isArray(r.standings) && r.events && Number.isInteger(r.seed)) {
          this.book.slots[mode] = r;
        }
        const b = data.best?.[mode];
        if (b?.mode === mode && Number.isFinite(b.seconds)) this.book.best[mode] = b;
      }
      if (this.book.slots[data.last as Mode]) this.book.last = data.last;
    } catch {
      this.failed = true;
    }
  }

  write() {
    if (!this.disk) return;
    try {
      this.disk.setItem(namespace, JSON.stringify(this.book));
      this.failed = false;
    } catch { this.failed = true; }
  }

  put(run: Run, save?: unknown, checkpoint = false) {
    if (save != null) run.resume = save;
    if (checkpoint) run.checkpoint = structuredClone(save);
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
