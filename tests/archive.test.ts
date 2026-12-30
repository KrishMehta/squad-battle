import assert from 'node:assert/strict';
import test from 'node:test';

import { Archive, defaults, namespace } from '../src/archive';
import { advance, complete, newRun, restart } from '../src/campaign';
import { idleInput, type Preferences } from '../src/contracts';
import { Mission } from '../src/heist/mission';
import { match } from '../src/mats/match';
import { presets } from '../src/rider/pose';

const prefs = { fov: 69, bob: 0.45, shake: 0.35, horizon: 0.84, quality: 2, reduced: false } as Preferences;
const result = { won: true, title: 'Won', description: '', seconds: 420 };
const best = { leg: 'heist', mode: 'trial', difficulty: 'standard', rider: 0, won: true, seconds: 96 };

function read(raw: unknown) {
  const writes: string[] = [];
  const archive = new Archive(prefs, {
    getItem: key => key === namespace ? JSON.stringify(raw) : null,
    setItem: key => writes.push(key)
  });
  assert.deepEqual(writes, [], 'Loading the archive must not overwrite local storage');
  return archive;
}

test('Ignore invalid preferences without resetting other controls or camera views', () => {
  const options = {
    difficulty: 'constructor', quality: 1.5, adaptive: 'true', nightLift: -1, fov: 180, shoulder: 0, distance: 0,
    sensitivity: -4, padSpeed: 3, touchSpeed: 0, master: 8, effects: -1, music: 0, bob: 0.6, reduced: true,
    views: { race: true, mats: 'false', heist: false }
  };
  const saved = read({ options }).book.options;
  assert.deepEqual(saved, { ...defaults(prefs), reduced: true, music: 0, bob: 0.6,
    views: { race: true, mats: false, heist: false } });
  const limits = { ...saved, quality: 3, fov: 52, distance: 1.5, shoulder: -1, sensitivity: 2.6,
    padSpeed: 0.25, touchSpeed: 2.5, nightLift: 0.75, master: 1, difficulty: 'expert' };
  assert.deepEqual(read({ options: limits }).book.options, limits);
});

test('Old saves use Simple sparring, and choosing Classic persists independently of difficulty', () => {
  assert.equal(read({ options: { difficulty: 'standard' } }).book.options.simpleMats, true);
  assert.equal(read({ options: { simpleMats: 'false' } }).book.options.simpleMats, true);
  const options = read({ options: { difficulty: 'guided', simpleMats: false } }).book.options;
  assert.equal(options.simpleMats, false);
  assert.equal(options.difficulty, 'guided');
});

test('Filter broken attempts before the history cap and retain only successful heist bests', () => {
  const broken = [null, { mode: 'constructor' }, { leg: 'other' }, { rank: 25 }, { seconds: -1 }, { won: 1 },
    { rider: presets.length }, { difficulty: 'easy' }, { stats: {} }, { stats: [null] }, { stats: [['label', 3]] }];
  const history = Array.from({ length: 65 }, (_, i) => ({ ...best, seconds: 100 + i, stats: [['Orders', String(i)]] }));
  const archive = read({
    history: [...broken.map(fields => fields && { ...best, ...fields }), ...history],
    best: { trial: best, challenge: { ...best, mode: 'challenge', won: false },
      story: { ...best, mode: 'story', leg: 'race' }, practice: { ...best, mode: 'practice', seconds: -1 } }
  });
  assert.equal(archive.failed, false);
  assert.deepEqual(archive.book.history, history.slice(0, 60));
  assert.deepEqual(archive.book.best, { trial: best });
});

test('Isolate damaged progress and rebuild the leaderboard from validated event results', () => {
  const story = newRun('story', 'race', 0, 'guided', 8);
  complete(story, { ...result, rank: 7 });
  advance(story);
  complete(story, { ...result, stats: [['Bouts won', '3 / 4']] });
  advance(story);
  const trial = newRun('trial', 'heist', 0, 'standard', 24);
  for (const damage of [{ events: [] }, { events: { mats: { ...result, stats: [] } } },
    { events: { mats: { ...result, stats: [['Bouts won', 'many']] } } }, { events: { race: null } },
    { leg: 'unknown' }, { rider: -1 }, { difficulty: 'bad' }, { seed: 2.4 }, { finished: 'yes' }]) {
    const { book } = read({ last: 'trial', slots: { story: { ...story, standings: [null] }, trial: { ...trial, ...damage } } });
    assert.equal(book.last, undefined);
    assert.deepEqual(book.slots.story?.standings, story.standings);
    assert.equal(book.slots.trial, undefined);
  }
  assert.equal(read({ last: 'toString' }).book.last, undefined);
});

test('Recover a real heist checkpoint when the latest save is truncated', () => {
  const run = newRun('story', 'heist', 0, 'standard', 8);
  const mission = new Mission(run);
  mission.step(1 / 120, idleInput());
  const checkpoint = mission.save();
  for (const damage of [{ leaves: {} }, { player: null }, { mates: [null] }, { guards: [] }, { recon: {} },
    { slack: { office: 3 } }, { wards: { private: { ticks: [] } } }, { page: 'ward', ward: 'none' },
    { shutters: {} }, { shutters: { ...checkpoint.shutters, rows: [-1, 1, 3] } },
    { shutters: { ...checkpoint.shutters, shaded: [8] } }]) {
    const { book } = read({ slots: { story: { ...run, checkpoint, resume: { ...checkpoint, ...damage } } } });
    const slot = book.slots.story!;
    assert.deepEqual(slot.resume, checkpoint);
    const continued = new Mission({ ...slot, restored: slot.resume });
    continued.step(1 / 120, idleInput());
    assert.ok(continued.s.elapsed > checkpoint.elapsed);
  }
});

test('Keep pre-reconnaissance saves and discard only a broken retry checkpoint', () => {
  const run = newRun('story', 'heist', 0, 'standard', 8);
  const resume = { ...new Mission(run).save(), recon: undefined, shutters: undefined };
  const { book } = read({ last: 'story', slots: { story: { ...run, resume, checkpoint: { schema: 1, mode: 'story' } } } });
  assert.equal(book.last, 'story');
  assert.deepEqual(book.slots.story!.resume, JSON.parse(JSON.stringify(resume)));
  assert.equal(book.slots.story!.checkpoint, undefined);
  const continued = new Mission({ ...run, restored: book.slots.story!.resume });
  assert.ok(continued.s.recon);
  assert.deepEqual(continued.s.shutters.rows, [-1, -1, -1]);
});

test('Recover a practice match without carrying over the wrong rider or malformed bout list', () => {
  const run = newRun('practice', 'mats', 10, 'guided', 32);
  const checkpoint = match(run);
  const resume = { ...checkpoint, chosen: 777, results: 'bad' };
  const slot = read({ slots: { practice: { ...run, checkpoint, resume } } }).book.slots.practice!;
  assert.deepEqual(slot.resume, checkpoint);
  restart(slot, true);
  assert.deepEqual(slot.resume, checkpoint);
});

test('Keep a real match and remove a damaged race checkpoint without blocking future writes', () => {
  const race = newRun('story', 'race', 0, 'guided', 8);
  const mats = newRun('practice', 'mats', 3, 'standard', 13);
  const resume = match(mats);
  const raw = { last: 'practice', slots: {
    story: { ...race, checkpoint: { gate: -1, f: null } },
    practice: { ...mats, resume }
  } };
  const disk = new Map([[namespace, JSON.stringify(raw)]]);
  let blocked = true;
  const archive = new Archive(prefs, {
    getItem: key => disk.get(key) ?? null,
    setItem(key, value) {
      if (blocked) throw Error('Storage full');
      disk.set(key, value);
    }
  });
  assert.deepEqual(archive.book.slots.story, race);
  assert.deepEqual(archive.book.slots.practice?.resume, resume);
  archive.write();
  assert.ok(archive.failed);
  blocked = false;
  archive.write();
  assert.equal(archive.failed, false);
  assert.deepEqual([...disk.keys()], [namespace]);
  assert.deepEqual(JSON.parse(disk.get(namespace)!).slots.story, race);
});
