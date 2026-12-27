import type { Speech } from '../audio/types';
import { articulation, voices, type Voice } from '../audio/voices';
import { head } from './motion';
import { obstruction } from './space';
import type { Message, Operation } from './state';

export const messGuards = [
  { x: 55.316, y: 0, z: 9.492 },
  { x: 56.774, y: 0, z: 9.493 }
];

const speaker = {
  captain: 'Captain', dispatch: 'Dale', landing: 'Off duty 1', cadet: 'Off duty 0',
  relief: 'Off duty 1', well: 'Off duty 0',
  captainAlarm: 'Captain', captainChart: 'Captain', captainSearch: 'Captain',
  daleAlarm: 'Dale', daleChart: 'Dale', daleSearch: 'Dale'
} as const satisfies Record<Voice, string>;

const lines = {
  Captain: { report: 'captain', search: 'captainSearch', alarm: 'captainAlarm', chart: 'captainChart' },
  Dale: { report: 'dispatch', search: 'daleSearch', alarm: 'daleAlarm', chart: 'daleChart' }
} as const;

export function patrolVoice(name: string, line: keyof typeof lines.Captain) {
  if (name === 'Captain' || name === 'Dale') return lines[name][line];
}

// The line age follows the reader's clock even when orders slow patrols.
// Use the same take for the face, position and sound after a save or pause.
export function speaking(line: Message) {
  if (!line.spoken || line.age >= line.hold) return;
  let voice: Voice = line.spoken;
  let age = line.age;
  if (voice === 'landing' && age >= 2.62) {
    voice = 'cadet';
    age -= 2.62;
  } else if (voice === 'relief' && age >= 2.81) {
    voice = 'well';
    age -= 2.81;
  }
  if (!Object.hasOwn(voices, voice) || age < 0 || age >= voices[voice][1]) return;
  return { voice, age, speaker: speaker[voice], mouth: articulation(voice, age) };
}

export function overheard(s: Operation): Speech | undefined {
  const part = speaking(s.line);
  if (!part || s.stage === 'present') return;
  const { voice, age, speaker } = part;
  const p = speaker === 'Off duty 0' ? messGuards[0] : speaker === 'Off duty 1' ? messGuards[1] :
    s.guards.find(g => g.name === speaker && g.mode !== 'dazed' && g.mode !== 'checking');
  if (!p) return;
  const point = { x: p.x, y: p.y + (speaker === 'Captain' ? 1.72 : 1.58), z: p.z };
  return { voice, age, point, blocked: obstruction(head(s.player), point, s.leaves) };
}
