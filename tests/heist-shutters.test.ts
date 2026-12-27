import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput } from '../src/contracts';
import { target } from '../src/heist/focus';
import { dossier } from '../src/heist/intelligence';
import { extract } from '../src/heist/investigation';
import { exposure, lamps } from '../src/heist/lights';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { pageFor } from '../src/heist/pages';
import { circuitAt, darken, duration, restoreLight } from '../src/heist/shutters';
import { ask } from '../src/heist/state';
import { shutterHit } from '../src/ui/patrol-board';

const setup = { mode: 'story', seed: 8, difficulty: 'standard', rider: 0 } as const;
const use = (m: Mission) => {
  const input = idleInput();
  input.pressed.add('use');
  m.step(1 / 120, input);
};

function atKeeper(key = true) {
  const m = new Mission(setup);
  m.begin();
  m.s.player = entrant(dossier.shutters.x, dossier.shutters.z + 1.29);
  if (key) m.s.items.push('key');
  assert.equal(target(m.s)?.id, 'shutters');
  use(m);
  assert.equal(m.s.page, 'shutters');
  return m;
}

test('The board requires the keeper’s key and each physical dial points at one wing', () => {
  const m = atKeeper(false);
  assert.ok(pageFor(m.s)?.choices.find(c => c.key === 'wind')?.disabled);
  m.choose('row/1/2');
  m.choose('wind');
  assert.equal(m.s.shutters.phase, 'idle');
  m.choose('back');
  m.s.items.push('key');
  use(m);
  for (const i of [0, 1, 2]) for (const j of [0, 1, 2]) {
    const mark = shutterHit((752 + 472 * j) / 2048, (1000 - 330 * i) / 1280);
    assert.equal(mark, 'row/' + i + '/' + j);
    m.choose(mark);
    assert.equal(m.s.shutters.rows[i], j);
    m.choose(mark);
    assert.equal(m.s.shutters.rows[i], -1);
  }
  assert.equal(shutterHit(0.08, 0.38), undefined);
  assert.equal(m.s.extinguished.length, 0);
});

test('The three independent shutters cover every wing and share the duration of one spring', () => {
  const ids = new Set(lamps.filter(l => l.kind === 'hall').map(l => {
    const { row, wing } = circuitAt(l.room, l.x);
    return row + '/' + wing;
  }));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert(ids.has(i + '/' + j));
  const m = atKeeper();
  const q = m.s.shutters;
  for (const [i, seconds] of [180, 115, 75].entries()) {
    m.choose('row/' + i);
    assert.equal(duration(q.rows), seconds);
  }
  m.choose('wind');
  assert.equal(q.phase, 'armed');
  assert.equal(m.s.extinguished.length, 0);
  use(m);
  m.choose('disarm');
  assert.equal(duration(q.rows), 0);
  m.choose('wind');
  assert.equal(q.phase, 'idle');
});

test('A signal from a distance shades the marked patrols and a reload preserves the spring', () => {
  const m = atKeeper();
  const index = lamps.findIndex(l => l.room === 'dispatch');
  const other = lamps.findIndex(l => l.room === 'records');
  const existing = lamps.findIndex(l => l.room === 'dispatch' && l !== lamps[index]);
  m.s.extinguished.push(existing);
  m.choose('row/1/2');
  m.choose('timing');
  m.choose('wind');
  assert.equal(m.s.shutters.trigger, 'signal');
  const point = lamps[index];
  m.s.player = entrant(point.x, point.z);
  const light = exposure(m.s.player, m.s.extinguished);
  m.signal();
  if (m.s.page === 'orders') m.choose('back');
  assert.ok(pageFor(m.s)?.choices.some(c => c.key === 'douse'));
  m.choose('douse');
  assert.equal(m.s.page, '');
  assert.ok(exposure(m.s.player, m.s.extinguished) < light);
  assert(!m.s.extinguished.includes(other));
  const restored = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(m.save())) });
  const { s, field } = restored;
  s.time += 179.99;
  restoreLight(s, field);
  assert.ok(s.extinguished.includes(index));
  s.time += 0.02;
  restoreLight(s, field);
  assert.deepEqual(s.extinguished, [existing]);
  darken(s, field);
  assert.equal(s.shutters.phase, 'spent');
});

test('The chart can trigger the shutters while immediate use needs no chart or follow-up order', () => {
  for (const immediate of [false, true]) {
    const m = atKeeper();
    m.choose('row/0/1');
    if (immediate) {
      m.choose('timing');
      m.choose('timing');
    }
    m.choose('wind');
    if (!immediate) {
      assert.equal(m.s.shutters.phase, 'armed');
      extract(m.s, m.field);
    }
    assert.equal(m.s.shutters.phase, 'dark');
    assert.ok(m.s.extinguished.some(i => lamps[i].room === 'grand'));
    assert.ok(m.s.extinguished.every(i => lamps[i].kind === 'hall'));
    m.s.time += 181;
    restoreLight(m.s, m.field);
    ask(m.s, 'shutters');
    m.choose('wind');
    assert.equal(m.s.shutters.phase, 'spent');
  }
});
