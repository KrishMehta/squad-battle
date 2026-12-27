import assert from 'node:assert/strict';
import test from 'node:test';

import { Archive, namespace } from '../src/archive';
import { advance, complete, newRun, restart, rewind } from '../src/campaign';
import type { Preferences } from '../src/contracts';
import { Mission } from '../src/heist/mission';
import type { Operation } from '../src/heist/state';

const prefs = { fov: 69, quality: 2 } as Preferences;

function storage() {
  const values = new Map<string, string>([['war-games.v1', 'saved'], ['the-gauntlet.v1', 'saved']]);
  return {
    values, quota: false,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.quota && JSON.parse(value).slots.story.earlier) throw new DOMException('Full', 'QuotaExceededError');
      values.set(key, value);
    }
  };
}

function checkpoints() {
  const run = newRun('story', 'race', 0, 'standard', 8);
  const disk = storage();
  const archive = new Archive(prefs, disk);
  const result = { title: 'Finished', description: '', won: true, seconds: 540 };
  complete(run, { ...result, rank: 5 });
  advance(run);
  complete(run, { ...result, stats: [['Bouts won', '4 / 4']] });
  advance(run);
  const s = new Mission(run).s;
  for (const stage of ['planning', 'scout', 'infiltration', 'study', 'escape'] as const) {
    s.stage = stage;
    s.time += 75;
    s.elapsed += 76;
    s.plan.set = stage !== 'planning';
    s.carrying = stage === 'escape';
    if (stage === 'study') s.read.push('shift');
    archive.put(run, structuredClone(s), true);
  }
  return { archive, run, disk };
}

test('A second approach restores the previous clock, inventory and patrols without losing the first two results', () => {
  const { archive, run, disk } = checkpoints();
  const before = structuredClone(run.events);
  const loss = { won: false, seconds: 500, title: 'Taken by the watch', description: 'Spotted' };
  complete(run, loss);
  archive.record(run, loss);
  const saved = new Archive(prefs, disk);
  const slot = saved.book.slots.story!;
  const old = structuredClone(slot);
  for (const index of [-1, 0.5, 3, NaN]) assert.equal(rewind(slot, index), false);
  assert.deepEqual(slot, old);
  assert.deepEqual(slot.earlier?.map(s => s.stage), ['study', 'infiltration', 'scout']);
  restart(slot, true);
  assert.equal((slot.resume as Operation).stage, 'escape');
  assert.equal(slot.earlier?.length, 3);
  assert.ok(rewind(slot, 1));
  assert.deepEqual(slot.events, before);
  assert.equal(slot.finished, false);
  assert.deepEqual(slot.resume, old.earlier?.[1]);
  assert.equal((slot.resume as Operation).carrying, false);
  assert.deepEqual((slot.resume as Operation).read, []);
  assert.equal((slot.resume as Operation).time, 225);
  assert.deepEqual(slot.earlier?.map(s => s.stage), ['scout']);
  const restored = new Mission({ ...slot, restored: slot.resume });
  restored.s.guards[0].memory.push('alarm');
  saved.put(slot, restored.save());
  const returned = new Archive(prefs, disk);
  const again = returned.book.slots.story!;
  assert.equal(returned.book.history.length, 1);
  assert.deepEqual((again.resume as Operation).guards[0].memory, ['alarm']);
  assert.deepEqual((again.checkpoint as Operation).guards[0].memory, []);
  restart(again);
  assert.equal(again.resume, undefined);
  assert.equal(again.earlier, undefined);
  assert.deepEqual(again.events, before);
});

test('Damage to one fallback does not affect the remaining stages or unrelated games', () => {
  const { run, disk } = checkpoints();
  const [study, entry, recon] = run.earlier!;
  disk.values.set(namespace, JSON.stringify({ slots: { story: { ...run, checkpoint: null, resume: {},
    earlier: [null, { ...study, seed: 42 }, { ...study, guards: [] }, { ...study, mode: 'trial' }, { ...study, won: true },
      { ...study, limit: 4 }, entry, entry, study, recon] } } }));
  const saved = new Archive(prefs, disk);
  const slot = saved.book.slots.story!;
  assert.equal(saved.failed, false);
  assert.equal((slot.resume as Operation).stage, 'infiltration');
  assert.deepEqual(slot.earlier?.map(s => s.stage), ['scout']);
  assert.ok(rewind(slot, 0));
  assert.equal(rewind(slot, 0), false);
  saved.put(slot);
  assert.equal(disk.values.get('war-games.v1'), 'saved');
  assert.equal(disk.values.get('the-gauntlet.v1'), 'saved');
});

test('A tight storage quota keeps the latest save on disk and earlier marks in memory', () => {
  const { archive, run, disk } = checkpoints();
  disk.quota = true;
  archive.write();
  assert.ok(archive.limited && !archive.failed);
  const saved = new Archive(prefs, disk).book.slots.story!;
  assert.equal(saved.earlier, undefined);
  assert.equal((saved.resume as Operation).stage, 'escape');
  assert.equal(run.earlier?.length, 3);
  disk.quota = false;
  archive.write();
  assert.ok(!archive.limited && !archive.failed);
  assert.equal(new Archive(prefs, disk).book.slots.story!.earlier?.length, 3);
});
