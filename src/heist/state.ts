import type { Voice } from '../audio/voices';
import type { Mode, Setup } from '../contracts';
import type { Point } from '../sim/course';
import { hasAll, preparations, reliefFiles, type Recon } from './brief';
import { table, type Submission } from './intelligence';
import { entrant } from './motion';
import { shutters, type Shutters } from './shutters';
import { cadets, initialPlan, type Aim, type Name, type Squad } from './squad';
import { shutDoors } from './space';
import { watch } from './watch';

export type Page = 'plan' | 'assign' | 'map' | 'notes' | 'members' | 'orders' | 'ward' | 'chart' | 'inspect'
  | 'lectern' | 'show' | 'case' | 'proof' | 'offer' | 'answer' | 'judgement' | 'evidence'
  | 'shutters' | 'council' | 'leads' | 'relief' | 'mount' | 'compare' | 'deduce' | 'witness' | 'replace' | '';
export interface Ward { ticks: number[]; targets: number[]; ring: number; errors: number; help: number }
interface Remark {
  by: string;
  line: string;
  hold: number;
  spoken?: Exclude<Voice, 'cadet' | 'well'>;
}
export interface Message extends Remark {
  age: number;
  next?: Remark;
}
export interface Operation extends Squad {
  schema: 1;
  navVersion?: number;
  recon: Recon;
  shutters: Shutters;
  mode: Mode;
  seed: number;
  elapsed: number;
  limit: number;
  intro: number;
  stage: 'planning' | 'scout' | 'infiltration' | 'study' | 'escape' | 'present';
  page: Page;
  file: string;
  panel: string;
  note: string;
  returnPage: Page;
  command: Aim;
  selected: Name;
  drawer: number;
  drawerOpen: boolean;
  prizes: Submission[];
  selection: Submission;
  trace: number[];
  proof: number[];
  answers: number;
  challenge: number;
  show: number;
  verdict: number;
  part: number;
  mood: number;
  pageTurn: number;
  angle: number;
  tilt: number;
  zoom: number;
  text: boolean;
  wards: Record<string, Ward>;
  opened: string[];
  pinned: string;
  ward: string;
  capturedAt: number;
  graceUsed: boolean;
  safe: number;
  lastDoor: string;
  crossed: string;
  routeBack: string;
  coin: number;
  whispers: string[];
  scenario: string;
  line: Message;
  reach?: Point;
  lift: number;
  gestureTime: number;
  folding: number;
  carryAt: number;
  pickup: string;
  alarm: number;
  knocks: number;
  passAt?: number;
  pathLength: number;
  returned: number;
  elapsedReturn: number;
  won?: boolean;
  end: string;
  reminder: number;
  reason: string;
  tip: string;
  tipTime: number;
  exposed: number;
  aimStart: number;
  aiTime: number;
  signalTime: number;
  safeTime: number;
  focusAt: number;
  score: number;
  marks: Point[];
}

export function start(setup: Setup): Operation {
  const challenge = setup.mode === 'challenge';
  const difficulty = challenge ? 'expert' : setup.difficulty;
  const seed = setup.mode === 'story' ? 8 : setup.seed;
  const player = entrant();
  return {
    schema: 1, shutters: shutters(), recon: preparations(seed, setup.mode === 'story'), difficulty, seed, mode: setup.mode,
    player, guards: watch(seed, difficulty === 'expert'), leaves: shutDoors(), extinguished: [], mates: cadets(),
    intro: setup.mode === 'story' || challenge ? 0 : 30, stage: 'planning', page: '', elapsed: 0, time: 0,
    limit: difficulty === 'guided' ? 2160 : difficulty === 'expert' ? 1620 : 1980,
    alerts: 0, detections: 0, captured: false, immunity: 0, carrying: false, grace: 0, marked: 0, lastAlarm: -10,
    plan: initialPlan(), markedGuards: {}, combo: 0, casts: 0, orders: 0, coordinated: 0, actions: [],
    items: [], insights: ['muster'], read: [], assist: 0, wind: 0, decoy: null, engaged: [],
    slack: {}, pending: '', support: '', commandTime: -100, pinned: '', scenario: '',
    file: '', panel: '', note: '', returnPage: '', command: { point: table }, selected: 'Imogen', drawer: 0,
    drawerOpen: false, prizes: [], selection: 'map', trace: [], answers: 0, challenge: 0, show: 0, part: 0,
    mood: 0, verdict: 0, proof: [], wards: {}, opened: [], ward: '', pageTurn: 0, angle: 0, tilt: 0, zoom: 0,
    text: false, capturedAt: 0, graceUsed: false, safe: 0, lastDoor: '', crossed: '', routeBack: '', coin: 0,
    whispers: [], line: { by: '', line: '', age: 0, hold: 0 }, lift: 0, gestureTime: 0, folding: 0, carryAt: 0,
    pickup: '', alarm: 0, knocks: 0, pathLength: 0, returned: 0, elapsedReturn: 0, end: '', reminder: 0, reason: '',
    tip: '', tipTime: 0, exposed: 0, aimStart: 0, aiTime: 0, signalTime: 0, safeTime: 0, focusAt: 0, score: 0, marks: []
  };
}

export function record(list: string[], key: string) {
  if (!list.includes(key)) list.push(key);
}
export function caption(s: Operation, by: string, line: string, hold = 4.63, spoken?: Message['spoken']) {
  s.line = { by, line, hold, age: 0 };
  if (spoken) s.line.spoken = spoken;
}
// A room hint can wait for someone to finish. A warning, a direct order
// or a capture still replaces the conversation immediately.
export function afterSpeech(s: Operation, by: string, line: string, hold: number, spoken?: Remark['spoken']) {
  const current = s.line;
  if (!current.spoken || current.age >= current.hold) return caption(s, by, line, hold, spoken);
  if (current.next?.spoken || spoken === current.spoken) return;
  current.next = { by, line, hold };
  if (spoken) current.next.spoken = spoken;
}

export function tip(s: Operation, line: string, seconds = 6) {
  s.tip = line;
  s.tipTime = seconds;
}

export function remaining(s: Operation) {
  const seconds = Math.ceil(10800 * Math.max(0, 1 - (s.returned || s.time) / s.limit) - 1e-9);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export function ask(s: Operation, id: Page, returnPage: Page = '') {
  s.page = id;
  s.returnPage = returnPage;
  s.pageTurn = 0;
  s.angle = s.tilt = s.zoom = 0;
  s.text = false;
}

export function close(s: Operation) {
  const prev = s.page;
  const next = s.returnPage;
  if (prev === 'mount') return ask(s, next || 'proof');
  if ((prev === 'leads' || prev === 'evidence') && s.recon.origin === 'proof') return ask(s, 'proof');
  if (prev === 'compare') return ask(s, 'evidence', s.recon.origin);
  if (prev === 'deduce') return ask(s, 'compare', 'evidence');
  if (prev === 'evidence' && s.recon.origin === 'notes') return ask(s, 'notes', 'map');
  if (prev === 'evidence' || prev === 'relief' || prev === 'council') return ask(s, 'leads', s.recon.origin);
  if (prev === 'leads') {
    if (s.recon.origin === 'map') return ask(s, 'map', s.plan.set ? '' : 'plan');
    if (s.recon.origin === 'notes') return ask(s, 'notes', 'map');
    return ask(s, 'plan');
  }
  if (prev === 'inspect') {
    if (!next && s.recon.relief === 'open' && reliefFiles.includes(s.file) && hasAll(s, reliefFiles)) {
      tip(s, '{plan}  Reconnaissance · Ask Heaton for a relief order', 7);
    } else if (!next && s.file === 'field' && s.recon.proven.length < 3) {
      tip(s, '{plan}  Evidence · Compare the reports to call a witness', 7);
    }
    s.file = '';
    if (next === 'notes') return ask(s, 'notes', 'map');
  }
  if (prev === 'orders' && next === 'members') return ask(s, 'members');
  if (prev === 'proof') return ask(s, 'chart');
  if (prev === 'assign') return ask(s, 'plan');
  if (prev === 'notes') return ask(s, 'map');
  if (s.stage === 'present') return;
  ask(s, next);
}
