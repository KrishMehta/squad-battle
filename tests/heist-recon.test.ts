import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput } from '../src/contracts';
import { aligned, copyFiles, nextFile, reliefFiles } from '../src/heist/brief';
import { destination, objective } from '../src/heist/directions';
import { dossier, warMap } from '../src/heist/intelligence';
import { extract } from '../src/heist/investigation';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { pageFor } from '../src/heist/pages';
import { spot } from '../src/heist/plan';
import { argue, present } from '../src/heist/presentation';
import { studyWatch } from '../src/heist/recon';
import { mate } from '../src/heist/squad';
import { ask } from '../src/heist/state';

const setup = { seed: 8, mode: 'story', rider: 0, difficulty: 'standard' } as const;
const press = (m: Mission, key: string) => {
  assert.ok(pageFor(m.s)?.choices.some(c => c.key === key && !c.disabled), key + ' in ' + m.s.page);
  m.choose(key);
};
function underway() {
  const m = new Mission(setup);
  m.begin();
  m.s.player = entrant(1, 45);
  Object.assign(mate(m.s, 'Heaton'), spot(-1, 45), { order: 'follow' });
  return m;
}

test('A cadet at the briefing recommends a lead and takes an assignment', () => {
  const m = new Mission(setup);
  const input = idleInput();
  input.pressed.add('signal');
  m.step(1 / 120, input);
  assert.equal(m.s.page, 'council');
  assert.equal(m.s.recon.adviser, 'Imogen');
  press(m, 'council/Liam');
  press(m, 'role/Liam');
  assert.equal(mate(m.s, 'Liam').role, 'Reserve');
  press(m, 'lead/relief');
  assert.equal(m.s.page, 'plan');
  press(m, 'deploy');
  assert.equal(nextFile(m.s), 'decree');
  assert.equal(objective(m.s)[1], dossier.decree);
  assert.equal(destination(m.s)[1].z, 92);
  assert.equal(m.s.recon.consulted.join(), 'Imogen,Liam');
});

test('Story suggests local clues while respecting a smaller prize, a route upstairs or a pinned lead', () => {
  const m = underway();
  const s = m.s;
  assert.equal(nextFile(s), 'bulletin');
  ask(s, 'map');
  press(m, 'target');
  assert.equal(nextFile(s), undefined);
  assert.equal(objective(s)[1], dossier.convoy);
  s.plan.target = 'map';
  s.insights.push('walk');
  assert.equal(nextFile(s), 'wax');
  s.insights.push('gallery');
  assert.equal(nextFile(s), 'stamp');
  s.insights.push('office');
  assert.equal(nextFile(s), 'familypost');
  press(m, 'leads');
  press(m, 'lead/all');
  assert.equal(nextFile(s), 'bulletin');
  assert.equal(nextFile(new Mission({ ...setup, mode: 'trial' }).s), undefined);
});

test('Following a lead is reversible and does not take any object or overwrite the prize', () => {
  const m = underway();
  ask(m.s, 'map');
  press(m, 'leads');
  press(m, 'lead/all');
  assert.equal(nextFile(m.s), 'bulletin');
  assert.equal(m.s.items.length, 0);
  assert.equal(m.s.plan.target, 'map');
  ask(m.s, 'map');
  press(m, 'leads');
  press(m, 'lead/direct');
  assert.equal(nextFile(m.s), undefined);
  assert.equal(objective(m.s)[1], dossier.official);
});

test('Reading a pair of reports preserves both sources and follows the accessible text preference', () => {
  const m = underway(), s = m.s;
  s.read.push('bulletin', 'field');
  ask(s, 'evidence');
  press(m, 'finding/0');
  press(m, 'source/bulletin');
  press(m, 'source/field');
  assert.equal(pageFor(s)?.sources, undefined);
  assert.deepEqual(pageFor(s, true, true)?.sources, ['bulletin', 'field']);
  press(m, 'sources');
  assert.deepEqual(pageFor(s)?.sources, ['bulletin', 'field']);
  press(m, 'connect');
  assert.equal(s.page, 'deduce');
  assert.deepEqual(pageFor(s)?.sources, ['bulletin', 'field']);
  press(m, 'sources');
  assert.equal(pageFor(s)?.sources, undefined);
  press(m, 'conclude/1');
  assert.deepEqual(s.recon.proven, [0]);
});

test('Sketching a circuit needs a steady sightline from the player, not the camera', () => {
  const m = underway();
  m.s.player = entrant(-44, -33);
  const guard = m.s.guards[0];
  Object.assign(guard, spot(-44, -40));
  const study = () => { for (let i = 0; i < 53; i++) studyWatch(m.s, 0.05, m.field); };
  m.s.player.pitch = -0.04;
  m.s.player.yaw = Math.PI;
  study();
  assert.equal(m.s.recon.watched.length, 0);
  m.s.player.yaw = 0;
  m.s.player.speed = 3.9;
  study();
  assert.equal(m.s.recon.watched.length, 0);
  m.s.player.speed = 0;
  study();
  assert.deepEqual(m.s.recon.watched, ['Bel']);
  assert.equal(m.s.markedGuards.Bel, 9);
  m.s.player = entrant(-40, -41);
  m.s.player.pitch = 0;
  Object.assign(m.s.guards[3], spot(-40, -49));
  study();
  assert.ok(!m.s.recon.watched.includes('Nell'));
});

function relief(m: Mission) {
  m.s.items.push(...reliefFiles);
  ask(m.s, 'map');
  press(m, 'leads');
  press(m, 'relief');
}

test('Heaton must be close and ready. A sealed order can be held until the chart comes down', () => {
  const m = underway();
  relief(m);
  const h = mate(m.s, 'Heaton');
  const old = h.reserve;
  h.tired = 2;
  m.choose('send');
  assert.equal(m.s.recon.relief, 'open');
  h.tired = 0;
  for (const choice of ['word', 'word', 'bell', 'destination', 'destination', 'delay']) press(m, choice);
  assert.equal(m.s.recon.relief, 'ready');
  assert.ok(h.reserve < old);
  assert.equal(m.s.recon.taken.length, 0);
  const loaded = new Mission({ ...setup, restored: m.save() });
  extract(loaded.s, loaded.field);
  assert.equal(loaded.s.recon.relief, 'sent');
  assert.deepEqual(loaded.s.recon.taken, ['Orr', 'Ward']);
  assert.equal(loaded.s.guards.filter(g => g.reason === 'relief').length, 2);
  assert.ok(loaded.s.guards.some(g => g.reason === 'map'));
});

test('A mismatched relief order spends the seal and makes the targeted sentry more watchful', () => {
  const m = underway();
  relief(m);
  press(m, 'send');
  assert.equal(m.s.recon.relief, 'failed');
  assert.ok(m.s.guards.find(g => g.name === 'Orr')!.recently > 0);
  relief(m);
  assert.ok(!pageFor(m.s)?.choices.some(c => c.key === 'send'));
});

test('Reaching the chart first never silently plants the copy. A fitted copy suppresses the removal alarm', () => {
  const m = underway(), { s } = m;
  s.player = entrant(warMap.x - 1, warMap.z);
  s.trace = [8, 7, 6];
  ask(s, 'proof');
  assert.ok(!pageFor(s)?.choices.some(c => c.key === 'mount'));
  s.items.push(...copyFiles);
  press(m, 'mount');
  assert.ok(!aligned(s));
  m.choose('fit');
  assert.ok(!s.recon.fitted);
  while (s.recon.rotation) press(m, 'rotate');
  for (const key of ['right', 'right', 'up']) press(m, key);
  assert.ok(aligned(s));
  press(m, 'fit');
  assert.ok(!s.recon.swapped);
  extract(s, m.field);
  assert.ok(s.recon.swapped && s.carrying);
  assert.equal(s.alarm, 0);
  assert.ok(!s.guards.some(g => g.reason === 'map'));
});

test('The traced road links to a witness and returns to the decision at the wall', () => {
  const m = underway(), { s } = m;
  s.items.push('official', 'field');
  s.read.push(...s.items);
  s.trace.push(8, 7, 6);
  ask(s, 'proof');
  for (const key of ['evidence', 'finding/0', 'source/field', 'source/official', 'connect', 'conclude/1', 'back']) {
    press(m, key);
  }
  assert.equal(s.page, 'proof');
  assert.deepEqual(s.recon.proven, [0]);
  assert.ok(!pageFor(s)?.choices.some(c => c.key === 'evidence'));
  press(m, 'proof/0');
  assert.equal(s.page, '');
  assert.deepEqual(s.engaged, []);
});

for (const fit of [false, true]) test('Collect the last replacement part after lifting both pins and ' +
  (fit ? 'swap maps' : 'leave the frame bare'), () => {
  const m = underway(), { s } = m;
  s.stage = 'study';
  s.guards = [];
  s.trace.push(8, 7, 6);
  s.engaged.push(0, 1);
  s.items.push(...copyFiles);
  s.player = entrant(7.01, warMap.z);
  s.player.yaw = Math.PI / 2;
  Object.assign(mate(s, 'Rhiannon'), spot(6, -119.5));
  const input = idleInput();
  input.pressed.add('use');
  m.step(1 / 120, input);
  assert.equal(s.page, 'replace');
  assert.ok(!s.folding);
  press(m, 'mount');
  press(m, 'back');
  assert.equal(s.page, 'replace');
  if (fit) {
    press(m, 'mount');
    while (s.recon.rotation) press(m, 'rotate');
    for (const key of ['right', 'right', 'up', 'fit']) press(m, key);
    assert.match(s.tip, /pins are free/);
    m.step(1 / 120, input);
  } else press(m, 'roll');
  assert.equal(s.page, '');
  assert.ok(s.folding > 0);
  input.pressed.clear();
  for (let i = 0; i < 324; i++) m.step(1 / 120, input);
  assert.equal(s.carrying, true);
  assert.equal(s.recon.swapped, fit);
  assert.equal(s.alarm > 0, !fit);
});

test('Link a pair of reports, reject an unsupported answer and recover at the hearing', () => {
  const m = underway(), { s } = m;
  s.items.push('official', 'field', 'convoy');
  s.read.push(...s.items);
  ask(s, 'notes');
  for (const key of ['evidence', 'finding/0', 'source/convoy', 'source/official', 'connect']) press(m, key);
  assert.equal(s.page, 'compare');
  assert.ok(s.recon.comment);
  press(m, 'source/field');
  press(m, 'connect');
  press(m, 'conclude/0');
  assert.equal(s.page, 'compare');
  assert.equal(s.recon.proven.length, 0);
  press(m, 'connect');
  press(m, 'conclude/1');
  assert.deepEqual(s.recon.proven, [0]);
  s.prizes.push('map');
  present(s, 'map', m.field);
  for (let i = 0; i < 4; i++) press(m, 'next');
  press(m, 'offer');
  argue(s, 0, m.field);
  assert.equal(s.page, 'witness');
  const loaded = new Mission({ ...setup, restored: m.save() });
  for (const key of ['witness/call', 'answer/0', 'answer/2', 'conclude']) press(loaded, key);
  assert.equal(loaded.s.won, true);
  assert.deepEqual(loaded.s.recon.witnesses, [0]);
});
