import { dossier } from './intelligence';
import type { Name, Way } from './squad';
import type { Operation } from './state';

export const leads = {
  all: 'Full reconnaissance',
  lamps: 'Darken the stairs',
  relief: 'Change the watch',
  copy: 'Leave a copy',
  reports: 'The missing patrol',
  direct: 'Go straight for the prize'
};
export type Lead = keyof typeof leads;
export const purpose: Record<Lead, string> = {
  all: 'Scout three floors, shutter the lamps, arrange a relief, leave a teaching copy in the frame and build the case for the judges.',
  lamps: 'Read the register in the stacks. Look for the keeper’s key in the western passage. His board can darken a route past the watch.',
  relief: 'Heaton can move two sentries off their posts with a sealed relief order. Learn the watch routine before you give the order.',
  copy: 'A classroom chart in the same frame could fool a passing officer. Find a spare fitting and the instructions for mounting it.',
  reports: 'Compare reports from different offices. A witness can defend one disputed answer for each conclusion you prove.',
  direct: 'Follow the entry and exit you marked. Pick up any useful intelligence you find along the way.'
};

// The advisers suggest a job. Any combination of assignments remains legal.
export const advice: Record<Name, [Lead, string]> = {
  Imogen: ['all', 'We can walk out of here with more than a prize. Leave the room as we found it and bring me evidence that holds up under questions.'],
  Liam: ['relief', 'I can see a long way down that walk. I need a clear view of it first. A copy of the watch list would tell us where to put me.'],
  Rhiannon: ['copy', 'Don’t ask me to pull the whole chart through a wall. Give me a sight of the pins and I’ll take one end.'],
  Nadine: ['copy', 'The wardens bind their records in the same order they bind a door. Get me the notes from the Registry and I can loosen two rings.'],
  Quinn: ['relief', 'I can be seen running across the yard without setting foot in it. Put my projection where the guard will see it, and hide the real me.'],
  Sawyer: ['copy', 'If the frame has a spring catch, I can hold it open. A spare flight clasp from the stores would keep another sheet in place.'],
  Ridoc: ['relief', 'The service latch will burn your fingers. I’ll cool the metal. If we need a head start later, I can freeze a shut door as well.'],
  Emery: ['reports', 'Bring the reports by way of Dispatch. If we have to run, I can smother the lamps and catch the weight of the roll in a draft.'],
  Heaton: ['relief', 'Get me the relief list, a night pass and a seal. Listen to the off-duty watch as well. Then I can call a pair of them away.']
};

export const questions = [
  {
    title: 'The missing infantry', witness: 'Imogen',
    prompt: 'Which two accounts disagree over the number of soldiers at Glass Ford?',
    pairs: [['bulletin', 'field'], ['official', 'field']],
    question: 'Which number is unaccounted for on the public roll?',
    choices: ['Twelve reinforcements', 'Sixty-eight transfers', 'Eighteen desertions'], answer: 1,
    result: 'Sixty-eight transfers leave just twelve defenders. Both sealed and public returns refer to the same watch.'
  },
  {
    title: 'The grain wagons', witness: 'Rhiannon',
    prompt: 'Find the cargo manifest and the letter that explains why losing its crossing would cut off a post.',
    pairs: [['convoy', 'sealed']],
    question: 'Where would the loss of a single convoy matter most?',
    choices: ['At the quarry', 'At the western stacks', 'On the only supply road to Northcut'], answer: 2,
    result: 'The six unescorted wagons must cross at Glass Ford. There is no second road to Northcut.'
  },
  {
    title: 'The red marks', witness: 'Liam',
    prompt: 'Match the aides’ instructions about fresh ink to a dated warning received in the tower.',
    pairs: [['stamp', 'chimes']],
    question: 'What can you tell from the colour and timing of the flare?',
    choices: ['Fighting at the ford before sunrise', 'The road closed last month', 'A successful change of guard'], answer: 0,
    result: 'The chart is current. Northcut acknowledged a red warning from the ford before dawn.'
  }
] as const;

export interface Recon {
  lead: Lead;
  suggested: boolean;
  adviser: Name;
  consulted: Name[];
  origin: 'plan' | 'map' | 'notes' | 'proof';
  watched: string[];
  watching: string;
  attention: number;
  relief: 'open' | 'ready' | 'sent' | 'failed';
  wing: Way;
  word: number;
  bell: number;
  destination: number;
  taken: string[];
  fitted: boolean;
  swapped: boolean;
  offset: number[];
  rotation: number;
  finding: number;
  documents: string[];
  proven: number[];
  witnesses: number[];
  appeals?: { fact: number; began: number; answered: number }[];
  disputed: number;
  comment: string;
}

export function preparations(seed: number, suggested = false): Recon {
  return {
    suggested, lead: suggested ? 'all' : 'direct', adviser: 'Imogen', consulted: [], origin: 'plan', watched: [], watching: '', attention: 0,
    relief: 'open', wing: 'Centre', word: 0, bell: 0, destination: 0, taken: [],
    fitted: false, swapped: false, offset: [seed % 2 ? 2 : -2, seed % 3 ? 1 : -1], rotation: seed % 3 + 1,
    finding: 0, documents: [], proven: [], witnesses: [], disputed: -1, comment: ''
  };
}

export const reliefFiles = ['decree', 'watchlist', 'rumour', 'wax'];
export const copyFiles = ['teaching', 'clasp', 'familypost'];
const written = ['bulletin', 'convoy', 'stamp', 'chimes', 'sealed', 'field'];
const lampFiles = ['register', 'key', 'shutters'];
const together = ['bulletin', 'teaching', ...lampFiles, 'clasp', 'decree', 'watchlist', 'rumour', 'wax', 'convoy',
  'stamp', 'chimes', 'familypost', 'sealed', 'field'];
const clues: Record<string, string> = {
  register: 'Find the keeper’s register in the stacks', key: 'Take the lamp key from the western desk',
  shutters: 'Set the patrol lamps at the brass board',
  bulletin: 'Read the public brief in Tactics', teaching: 'Take the folded chart from the lectern',
  clasp: 'Find a spare clasp in the stores', decree: 'Inspect the pass on the stores table',
  watchlist: 'Check the cabinet in the watch mess', rumour: 'Listen at the eastern table in the mess',
  wax: 'Lift the seal impression in the Registry', convoy: 'Read the wagon ledger in Dispatch',
  stamp: 'Look for instructions in the aides’ quarters', chimes: 'Check the flare log in the signal tower',
  familypost: 'Read the note by the General’s books', sealed: 'Examine the General’s correspondence',
  field: 'Search the low cabinet on the west wall'
};

// A decision at the wall overrides the earlier reconnaissance route.
export function trackChart(s: Operation, choice = 1) {
  s.proof = [...s.proof.filter(n => n !== choice), choice];
  if (choice === 1 || s.plan.target !== 'garrison') s.plan.target = 'map';
  s.recon.lead = 'direct';
  s.recon.suggested = false;
}

export function nextFile(s: Operation, lead = s.recon.lead) {
  if (lead === 'direct' || s.carrying) return;
  const list = lead === 'lamps' ? lampFiles : lead === 'relief' ? reliefFiles : lead === 'copy' ? copyFiles : lead === 'reports' ? written : together;
  // First-time guidance follows the squad upstairs instead of insisting on a
  // return for missed clues. A lead pinned by the player stays on the plan.
  const suggested = s.recon.suggested && lead === s.recon.lead;
  if (suggested && s.plan.target !== 'map') return;
  const floor = !suggested ? 0 : s.insights.includes('gallery') ? 12 : s.insights.includes('walk') ? 6 : 0;
  const skipLamps = s.items.includes('shutters') || suggested && s.insights.includes('armoury');
  const missing = list.filter(id => dossier[id].y >= floor && !s.items.includes(id) &&
    !(skipLamps && lampFiles.includes(id)) && !(id === 'bulletin' && s.items.includes('official')));
  if (suggested && s.insights.includes('office')) {
    return missing.find(id => ['familypost', 'sealed', 'field'].includes(id));
  }
  // Avoid a needless crossing of either landing. Search the nearer side first.
  if (s.plan.entry === 'East') {
    for (const [a, b] of [['wax', 'convoy'], ['stamp', 'chimes']]) {
      if (missing[0] === a && missing.includes(b)) return b;
    }
  }
  return missing[0];
}

export function nextClue(s: Operation) {
  const id = nextFile(s);
  if (!id) return;
  const file = id === 'field' && !s.drawerOpen ? dossier.drawer : dossier[id];
  return { title: clues[id], file };
}

export function linked(s: Operation, i: number) {
  return questions[i].pairs.some(pair => pair.every(id => s.recon.documents.includes(id)));
}

export const hasAll = (s: Operation, ids: readonly string[]) => ids.every(id => s.items.includes(id));
export const sheetReady = (s: Operation) => hasAll(s, copyFiles) && s.trace.length === 3 && !s.carrying;
export const aligned = (s: Operation) => !s.recon.rotation && s.recon.offset.every(n => n === 0);
