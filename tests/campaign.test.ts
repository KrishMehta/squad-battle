import assert from 'node:assert/strict';
import test from 'node:test';

import { Archive, namespace } from '../src/archive';
import { advance, complete, newRun, orderBoard, restart, second } from '../src/campaign';
import type { Preferences } from '../src/contracts';

const prefs = { fov: 69, bob: 0.46, shake: 0.37, horizon: 0.7, quality: 2, reduced: false } as Preferences;
const stage = { title: 'Complete', description: '', seconds: 120, won: true };
function storage() {
  const data = new Map<string, string>([['war-games.v1', 'protected'], ['the-gauntlet.v1', 'protected']]);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) };
}

test('All race placements and every mat record lead into the deciding match in seventh', () => {
  for (let rank = 1; rank <= 24; rank++) for (let i = 0; i <= 3; i++) for (const won of [false, true]) {
    const run = newRun('story', 'race', 5, 'standard', 99);
    assert.equal(run.rider, 0);
    complete(run, { ...stage, rank });
    assert.equal(run.standings.length, 24);
    assert.equal(new Set(run.standings.map(r => r.name)).size, 24);
    assert.equal(run.standings[rank - 1].id, second);
    assert.ok(advance(run));
    assert.equal(orderBoard(run, 3, i)[6].id, second);
    complete(run, { ...stage, won, stats: [['Bouts won', i + Number(won) + ' / 4']] });
    assert.equal(run.standings[won ? 2 : 6].id, second);
    assert.ok(advance(run));
    complete(run, stage);
    assert.equal(run.standings[0].id, second);
    assert.equal(run.standings[0].heist, 60);
    assert.equal(advance(run), false);
    complete(run, { ...stage, won: false });
    assert.equal(run.standings[0].id, 12);
  }
});

test('Resume, restart and practice cannot overwrite an unrelated checkpoint', () => {
  const disk = storage();
  const a = new Archive(prefs, disk);
  const run = newRun('story', 'race', 0, 'guided', 3);
  a.put(run, { step: 12 }, true);
  a.put(run, { step: 89 });
  a.put(newRun('practice', 'mats', 8, 'standard', 9), { step: 42 });
  a.book.options.views.race = true;
  a.book.options.views.heist = false;
  a.write();
  const b = new Archive(prefs, disk);
  assert.equal(b.book.last, 'practice');
  assert.equal(b.book.slots.practice!.rider, 8);
  assert.deepEqual(b.book.options.views, { race: true, mats: false, heist: false });
  const copy = b.book.slots.story!;
  assert.deepEqual(copy.resume, { step: 89 });
  restart(copy, true);
  assert.deepEqual(copy.resume, { step: 12 });
  restart(copy);
  assert.equal(copy.resume, undefined);
  assert.deepEqual([...disk.data.keys()], ['war-games.v1', 'the-gauntlet.v1', namespace]);
  assert.equal(disk.data.get('war-games.v1'), 'protected');
  assert.equal(disk.data.get('the-gauntlet.v1'), 'protected');
});

test('Personal best requires a successful submission and survives reload', () => {
  const disk = storage();
  const a = new Archive(prefs, disk);
  const r = newRun('trial', 'heist', 0, 'guided', 41);
  assert.equal(r.difficulty, 'standard');
  assert.ok(a.record(r, stage));
  assert.ok(!a.record(r, { ...stage, seconds: 32, won: false }));
  assert.ok(!a.record(r, { ...stage, seconds: 131 }));
  assert.ok(a.record(r, { ...stage, seconds: 86 }));
  const b = new Archive(prefs, disk);
  assert.equal(b.book.best.trial?.seconds, 86);
  assert.equal(b.book.history.length, 4);
});

test('Blocked and corrupt storage support a playable in-memory game', () => {
  const a = new Archive(prefs, null);
  const r = newRun('challenge', 'race', 3, 'guided', 3);
  a.put(r, { step: 1 });
  assert.equal(a.book.slots.challenge!.difficulty, 'expert');
  assert.ok(a.failed);
  const disk = storage();
  disk.data.set(namespace, 'unreadable');
  const b = new Archive(prefs, disk);
  assert.equal(b.book.options.views.heist, true);
  assert.equal(b.failed, true);
});
