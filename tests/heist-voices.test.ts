import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput, type Setup } from '../src/contracts';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { messGuards, overheard, speaking } from '../src/heist/overheard';
import { spot } from '../src/heist/plan';
import { afterSpeech, caption } from '../src/heist/state';
import { whisper } from '../src/heist/story';
import { patrol } from '../src/heist/watch';

const setup: Setup = { mode: 'story', difficulty: 'standard', rider: 0, seed: 8 };

function scenario(x: number, z: number) {
  const game = new Mission(setup);
  const s = game.s;
  s.plan.set = true;
  s.stage = 'scout';
  s.time = s.intro = 120;
  s.player = entrant(x, z);
  s.line.age = 12;
  return game;
}

test('The two replies come from opposite seats and keep their place across a reload', () => {
  const { s, field } = scenario(56, 14.28);
  whisper(s, field);
  assert.equal(overheard(s)?.voice, 'landing');
  assert.equal(overheard(s)?.point.x, messGuards[1].x);
  s.line.age = 2.65;
  assert.equal(overheard(s)?.voice, 'cadet');
  assert.equal(overheard(s)?.point.x, messGuards[0].x);
  const loaded = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(s)) });
  assert.deepEqual(overheard(loaded.s), overheard(s));
  loaded.s.line.age = 5.2;
  assert.equal(overheard(loaded.s), undefined);
  assert.equal(speaking(loaded.s.line), undefined);
});

test('A fast listener keeps the second exchange and the relief clue without cutting off the first', () => {
  const game = scenario(56, 14.28);
  const { s } = game;
  s.insights.push('watch');
  whisper(s, game.field);
  s.line.age = 3.2;
  const input = idleInput();
  input.pressed.add('use');
  game.step(1 / 120, input);
  input.pressed.clear();
  assert.equal(s.line.spoken, 'landing');
  assert.equal(s.line.next?.spoken, 'relief');
  assert.ok(s.read.includes('rumour') && s.items.includes('rumour'));
  afterSpeech(s, 'Violet', 'A hint from another room', 5);
  const next = new Mission({ ...setup, restored: game.save() });
  for (let i = 0; i < 300; i++) next.step(1 / 120, input);
  assert.equal(overheard(next.s)?.voice, 'relief');
  assert.equal(next.s.line.next, undefined);
  assert.match(next.s.line.line, /courtyard well/);
  for (let i = 0; i < 420; i++) next.step(1 / 120, input);
  assert.equal(overheard(next.s)?.voice, 'well');
  assert.equal(overheard(next.s)?.point.x, messGuards[0].x);
  caption(next.s, 'Imogen', 'Get clear!');
  assert.equal(overheard(next.s), undefined);
});

test('The captain moves as he speaks and opening the General’s door lets the full voice through', () => {
  const { s, field } = scenario(0, -109);
  s.guards = s.guards.filter(g => g.name === 'Captain');
  const captain = s.guards[0];
  Object.assign(captain, spot(0, -102));
  whisper(s, field);
  assert.equal(overheard(s)?.voice, 'captain');
  assert.ok(overheard(s)!.blocked > 0.4);
  s.leaves.office.open = 1;
  assert.equal(overheard(s)?.blocked, 0);
  captain.x += 0.37;
  s.line.age = 1.13;
  assert.equal(overheard(s)?.point.x, captain.x);
  assert.equal(overheard(s)?.age, 1.13);
  captain.mode = 'dazed';
  assert.equal(overheard(s), undefined);
});

test('A patrol call belongs to its sentry and never comes from a different storey', () => {
  const { s, field } = scenario(40, -41);
  s.guards = s.guards.filter(g => g.name === 'Dale');
  const dale = s.guards[0];
  Object.assign(dale, spot(39, -38));
  dale.y += 6;
  whisper(s, field);
  assert.equal(overheard(s), undefined);
  dale.y -= 6;
  s.time += 7;
  whisper(s, field);
  assert.equal(overheard(s)?.voice, 'dispatch');
  assert.equal(speaking(s.line)?.speaker, 'Dale');
  assert.match(s.line.line, /Dispatch/);
  s.line.age = 1.5;
  dale.visible = true;
  dale.suspicion = 0.8;
  whisper(s, field);
  assert.equal(overheard(s), undefined, 'a near detection cuts the report short');
  dale.visible = false;
  s.line.age += 0.19;
  whisper(s, field);
  assert.equal(overheard(s), undefined, 'stepping back into cover does not restart an interrupted line');
});

for (const [name, x, z] of [['Captain', 0, -102], ['Dale', 40, -39]] as const) {
  test(name + ' changes from a search to the right alarm on seeing a cadet or the map', () => {
    for (const carrying of [false, true]) {
      const { s, field } = scenario(x, z - 0.8);
      s.guards = s.guards.filter(g => g.name === name);
      const guard = s.guards[0];
      Object.assign(guard, spot(x, z), { yaw: 0, suspicion: 0.999, mode: 'search' });
      s.carrying = carrying;
      const who = name.toLowerCase();
      whisper(s, field);
      assert.equal(overheard(s)?.voice, who + 'Search');
      assert.equal(speaking(s.line)?.speaker, name);
      s.line.age = 1.27;
      patrol(s, 1 / 120, field);
      assert.equal(s.detections, 1);
      assert.equal(overheard(s)?.voice, who + (carrying ? 'Chart' : 'Alarm'));
      assert.equal(speaking(s.line)?.speaker, name);
      assert.equal(s.line.age, 0);
      assert.match(s.line.line, carrying ? /chart/ : /Cadet/);
      guard.mode = 'dazed';
      assert.equal(overheard(s), undefined);
    }
  });
}
