import { dossier } from './intelligence';
import { lamps } from './lights';
import type { Field } from './movement';
import { action, back, type Prompt } from './prompts';
import { routes } from './squad';
import { ask, caption, record, tip, type Operation } from './state';

export const floors = ['Covered walk', 'Offices', 'Command'];
export const circuits = [
  ['West stair', 'Grand stair', 'Service stair'],
  ['Registry', 'Officers', 'Dispatch'],
  ['Aides', 'General', 'Signals']
];
export interface Shutters {
  rows: number[];
  trigger: 'chart' | 'signal' | 'now';
  phase: 'idle' | 'armed' | 'dark' | 'spent';
  shaded: number[];
  until: number;
}

export const shutters = (): Shutters => ({
  rows: [-1, -1, -1], trigger: 'chart', phase: 'idle', shaded: [], until: 0
});

const zones = [
  ['west', 'grand', 'east'],
  ['records', 'guard', 'dispatch'],
  ['aides', 'lobby', 'office', 'cloak', 'signal', 'spiral', 'honour', 'servants']
];

// The shared galleries span all three wings. The oil lamps and moonlight
// are independent of the hanging mage lights on the keeper's board.
export function circuitAt(room: string, x: number) {
  const row = room === 'walk' ? 0 : room === 'gallery' ? 2 : zones.findIndex(rooms => rooms.includes(room));
  const wing = x < -19 ? 0 : x > 19 ? 2 : 1;
  return { row, wing };
}

export function duration(rows: number[]) {
  return [0, 180, 115, 75][rows.filter(i => i >= 0).length];
}

const timing = { chart: 'When the chart drops', signal: 'On my signal', now: 'At once' };

export function shutterPrompt(s: Operation): Prompt {
  const { rows, trigger, phase } = s.shutters;
  const seconds = duration(rows);
  const charged = phase === 'idle' || phase === 'armed';
  const key = s.items.includes('key');
  const ready = key && charged;
  const body = !key ? 'The keeper has left the lamp key on the desk beside the western stairs.' :
    phase === 'spent' ? 'The spring has run down. The patrol lamps are burning again.' :
      phase === 'dark' ? 'The shutters are down. They will open again when the spring runs out.' :
        'One wing on each level. The more lamps you shutter, the sooner the light returns. Choose your route and when to cast it into shadow.';
  const hint = trigger === 'signal' ? 'Open {signal} and choose Douse the lamps when you reach the watch.' :
    trigger === 'chart' ? 'Wind the spring. You can still use {signal} to douse the lamps early.' :
      'Useful for a quick ascent. Keep the blue flame low or the watch can still see you.';
  return {
    tag: 'Lamplighter’s passage  /  ' + (seconds ? seconds + ' seconds' : 'One spring'),
    heading: 'Patrol lamps', art: 'shutters', body,
    choices: [
      ...floors.map((floor, i) => action('row/' + i, floor, routes[rows[i]] ?? 'Lit', rows[i] >= 0, !ready)).reverse(),
      action('timing', 'Release', timing[trigger], false, !ready),
      action('wind', trigger === 'now' ? 'Lower the shutters' : 'Wind the spring', seconds ? seconds + ' s' : 'Select a wing',
        !!seconds, !ready || !seconds),
      ...(phase === 'armed' ? [action('disarm', 'Release the spring')] : []), back
    ],
    hint: !key ? 'Use the lamplighter’s own key. An officer’s key will not turn here.' :
      ready ? hint : 'Each spring winds only once a night.'
  };
}

export function darken(s: Operation, field: Field) {
  const q = s.shutters;
  if (q.phase !== 'armed') return;
  q.phase = 'dark';
  q.until = s.time + duration(q.rows);
  for (const [i, l] of lamps.entries()) {
    if (l.kind !== 'hall' || s.extinguished.includes(i)) continue;
    const { row, wing } = circuitAt(l.room, l.x);
    if (row < 0 || q.rows[row] !== wing) continue;
    q.shaded.push(i);
    s.extinguished.push(i);
  }
  field.cue('magic', undefined, 0.72);
  tip(s, 'Patrol lamps dark · ' + duration(q.rows) + ' s', 5);
}

export function restoreLight(s: Operation, field: Field) {
  const q = s.shutters;
  if (q.phase !== 'dark' || s.time < q.until) return;
  q.phase = 'spent';
  // Preserve lamps put out earlier or elsewhere by Emery.
  s.extinguished = s.extinguished.filter(i => !q.shaded.includes(i));
  q.shaded = [];
  field.cue('metal', undefined, 0.35);
  if (!s.marked) tip(s, 'The shutters have lifted', 3);
}

export function openBox(s: Operation, field: Field) {
  field.cue(s.items.includes('key') ? 'unlock' : 'lock', dossier.shutters);
  ask(s, 'shutters');
}

export function setShutters(s: Operation, key: string, field: Field) {
  const q = s.shutters;
  if (s.page === 'members' && key === 'douse' && q.phase === 'armed') {
    darken(s, field);
    s.player.gesture = 0.86;
    s.orders++;
    ask(s, '');
    return true;
  }
  if (s.page !== 'shutters') return false;
  if (!s.items.includes('key') || q.phase === 'spent' || q.phase === 'dark') return true;
  const [id, i, j] = key.split('/');
  const row = Number(i), wing = Number(j);
  if (key === 'disarm' && q.phase === 'armed') {
    q.phase = 'idle';
    q.rows.fill(-1);
    field.cue('metal');
  } else if (key === 'wind' && duration(q.rows) > 0) {
    q.phase = 'armed';
    record(s.items, 'shutters');
    field.cue('unlock', dossier.shutters);
    ask(s, '');
    if (q.trigger === 'now') darken(s, field);
    else {
      caption(s, 'Violet', q.trigger === 'chart' ? 'When we lift the map, the lamps will go out.' :
        'One signal and the watch will be in the dark.');
      tip(s, '{signal}  Douse the lamps · ' + duration(q.rows) + ' s of cover', 5);
    }
  } else {
    if (key === 'timing') q.trigger = q.trigger === 'chart' ? 'signal' : q.trigger === 'signal' ? 'now' : 'chart';
    else if (id === 'row' && Number.isInteger(row) && floors[row]) {
      if (j == null) q.rows[row] = (q.rows[row] + 2) % 4 - 1;
      else if (Number.isInteger(wing) && routes[wing]) q.rows[row] = q.rows[row] === wing ? -1 : wing;
      else return true;
    } else return true;
    q.phase = 'idle';
    s.lift = 0.56;
    const { x, y, z } = dossier.shutters;
    const offset = [-0.114, 0.046, 0.206][row] ?? 0;
    s.reach = { x: x + (q.rows[row] >= 0 ? (q.rows[row] - 1) * 0.24 : 0.43),
      y: y + offset, z: z + 0.06 - offset * 0.29 };
    field.cue('metal', dossier.shutters, 0.47);
  }
  return true;
}
