import { insideRelease, solution, threadSlack, waitingForThread } from './focus';
import type { Field } from './movement';
import { byDoor } from './plan';
import { latch, pushSide } from './space';
import { ask, close, record, tip, type Operation, type Ward } from './state';

export const ticks = 12;
export const wrap = (n: number) => (n + ticks * 8) % ticks;
export const matched = (w: Ward, i: number) => w.ticks[i] === w.targets[i];

const wardDoors = ['office', 'private', 'cloak'];

export function ward(s: Operation, id: string) {
  const index = wardDoors.indexOf(id);
  const n = s.seed * 17 + 13 * index;
  if (!s.wards[id]) {
    const targets = [wrap(n), wrap(n * 3 + 3), wrap(n * 5 - 2)];
    const gaps = [3 + n % 5, 1 + n % 2, 4 + n % 4];
    s.wards[id] = { targets, ticks: targets.map((t, i) => wrap(t + gaps[i])), ring: 0, errors: 0, help: 0 };
  }
  const w = s.wards[id];
  while (w.help < (s.slack[id] ?? 0)) {
    w.ticks[w.help] = w.targets[w.help];
    w.ring = ++w.help;
  }
  return w;
}

function releaseWard(s: Operation, id: string, field: Field) {
  const w = ward(s, id);
  if (!w.ticks.every((_, j) => matched(w, j))) return false;
  const o = byDoor[id], d = s.leaves[id];
  d.released = true;
  field.nav.refresh();
  field.cue('ward', latch(o, 0));
  if (s.page === 'ward' && s.ward === id) close(s);
  tip(s, o.alarm && !d.muted ? 'Ward open · {peek} first to keep the door silent' : 'The ward is down. Open the door.');
  return true;
}

// Nadine may finish a ring after the player has already aligned the others
// and stepped away. Completing that cast should never dismiss another page.
export function assistWards(s: Operation, field: Field) {
  for (const id of wardDoors) {
    if (!s.slack[id] || !s.wards[id] || s.leaves[id].released) continue;
    if (releaseWard(s, id, field)) field.say('Nadine', 'That was the last thread. The ward is down.');
  }
}

export function rotateWard(s: Operation, id: string, field: Field) {
  const w = ward(s, s.ward);
  const o = byDoor[s.ward];
  if (id === 'in' || id === 'out') {
    if (id === 'out') w.ring = w.ring === w.help ? 2 : w.ring - 1;
    else w.ring = w.ring === 2 ? w.help : w.ring + 1;
    return;
  }
  if (id.startsWith('ring')) {
    const i = Number(id.slice(-1));
    if (i >= w.help && i < 3) w.ring = i;
    return;
  }
  if (id !== 'cw' && id !== 'ccw') return;
  const sign = id === 'cw' ? 1 : -1;
  const i = w.ring;
  const p = latch(o, 0);
  s.reach = p; s.lift = 0.48;
  w.ticks[i] = wrap(w.ticks[i] + sign);
  if (i < 2) w.ticks[i + 1] = wrap(w.ticks[i + 1] + (i === 1 ? -1 : 1) * sign);
  field.cue(matched(w, i) ? 'unlock' : 'lock', p, 0.64);
  if (releaseWard(s, o.id, field)) return;
  if (matched(w, i) && i < 2) w.ring++;
  if (i > 0 && !matched(w, i - 1)) {
    w.errors++;
    if (w.errors % 6 === 1) field.noise(o, 8, 'knot');
  }
}

export function turnDoor(s: Operation, id: string, field: Field, partial = false) {
  const p = s.player;
  const o = byDoor[id], d = s.leaves[id];
  if (!partial && waitingForThread(d)) return;
  const point = latch(o, d.open);
  s.reach = point;
  s.lastDoor = id;
  s.lift = 0.95;
  if (!d.released && d.frozen <= 0) {
    const retreat = insideRelease(p, o);
    const keys = s.items.includes('key') || s.items.includes('requisition');
    if (o.lock === 'ward' && !retreat) {
      s.ward = id;
      ward(s, id);
      field.cue('magic', point);
      ask(s, 'ward');
      return;
    }
    if (retreat || o.lock === 'key' && keys ||
      o.lock === 'seal' && (s.items.includes('decree') || s.items.includes('wax')) ||
      o.lock === 'heat' && s.items.includes('pump') || o.lock === 'bolt') {
      d.released = true;
      field.cue('unlock', point);
      field.nav.refresh();
      if (o.lock === 'bolt' && !keys && !partial) field.noise(o, 12, 'bar');
    }
  }
  if (!d.released || d.frozen > 0) {
    field.cue('lock', point);
    tip(s, solution(s, o), 5);
    return;
  }
  const wasOpen = Math.abs(d.goal) > 0.33;
  if (partial) d.goal = d.goal === 0 ? pushSide(p, o) * 0.16 : 0;
  else d.goal = wasOpen ? 0 : Math.sign(d.open) || pushSide(p, o);
  if (d.goal) record(s.opened, id);
  if (threadSlack(d)) d.muted = true;
  if (Math.abs(d.goal) > 0.66 && o.alarm && !d.muted && !d.alarmed) {
    d.alarmed = true;
    s.alarm = 18;
    s.knocks++;
    field.noise(o, 44, 'alarm');
    field.cue('bell', point);
    field.say('Imogen', 'That was a bell thread. Get clear of the door!');
  } else {
    field.cue(partial ? 'creak' : d.goal ? 'door' : 'close', point, partial ? 0.48 : 0.82);
    field.noise(o, partial ? 1.86 : p.crouching ? 4.8 : 8.8, 'wood');
  }
}
