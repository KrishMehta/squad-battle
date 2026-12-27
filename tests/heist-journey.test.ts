import assert from 'node:assert/strict';
import test from 'node:test';

import { journey } from '../scripts/heist-journey';
import type { Journey } from '../scripts/heist-player';
import type { Setup } from '../src/contracts';
import { blockingDoor } from '../src/heist/focus';
import { byDoor } from '../src/heist/plan';
import { team } from '../src/heist/squad';

const story: Setup = { mode: 'story', difficulty: 'standard', seed: 8, rider: 0 };
const east: Journey = { route: 'east', style: 'quiet', exit: 'same' };

test('Retrieve the chart without triggering a single alarm, alert or pursuit', () => {
  const { s, ticks, checkpoints } = journey(story, { ...east, diversion: true });
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.crossed, 'Service stair');
  assert.equal(s.routeBack, s.crossed);
  assert.equal(s.alerts, 0);
  assert.equal(s.detections, 0);
  assert.equal(s.knocks, 0);
  assert.ok(s.valve?.frozen && s.actions.includes('Ridoc'));
  assert.equal(s.graceUsed, false);
  assert.ok(s.coordinated >= 1);
  assert.ok(s.actions.includes('Quinn') && s.actions.includes('Emery') && s.actions.includes('Rhiannon'));
  assert.ok(s.read.includes('official') && s.read.includes('sealed') && s.read.includes('field'));
  assert.ok(s.prizes.includes('map') && s.prizes.includes('convoy'));
  assert.deepEqual(s.trace, [8, 7, 6]);
  assert.deepEqual(s.engaged, [0, 1]);
  assert.ok(s.returned < s.limit && s.pathLength > 500);
  assert.ok(Math.abs(s.elapsed - ticks / 120) < 1e-6);
  assert.deepEqual(checkpoints, ['scout', 'infiltration', 'study', 'escape']);
});

test('Step out of the captain’s swing when the two sides reach the office door together', () => {
  const route: Journey = { ...east, exit: 'centre', diversion: true, watchValve: true };
  const { s, restarts } = journey(story, route, ['rime', 'door-office'], (s, command) => {
    if (command.frame === 'door-office') {
      assert.ok(blockingDoor(s, byDoor.office));
      assert.ok(s.leaves.office.open > 0 && s.leaves.office.open < 0.6);
    }
    if (command.frame === 'clear-office') {
      assert.ok(!blockingDoor(s, byDoor.office));
      assert.equal(s.leaves.office.open, 1);
      assert.ok(s.player.z < -109);
    }
  });
  assert.deepEqual(restarts, ['rime', 'door-office']);
  assert.ok(s.valve?.frozen && s.actions.includes('Imogen'));
  assert.equal(s.routeBack, 'Grand staircase');
  assert.ok(s.carrying && s.won);
});

test('Take the noisy route, keep the pass and recover after the sentry investigates', () => {
  const { s, restarts } = journey(story, { ...east, read: true, diversion: true, watchValve: true }, ['wheel', 'steam']);
  assert.deepEqual(restarts, ['wheel', 'steam']);
  assert.equal(s.valve?.frozen, false);
  assert.ok(s.read.includes('decree') && s.detections > 0);
  assert.ok(s.won && s.carrying);
});

test('Break pursuit with a reserve and still present the evidence', () => {
  const { s } = journey(story, east);
  assert.equal(s.won, true);
  assert.ok(s.detections > 0);
  assert.ok(s.graceUsed);
  assert.ok(s.actions.includes('Imogen'));
  assert.equal(s.verdict, 60);
});

test('Retrieve the warden’s notes and let Nadine unweave two rings at the private entrance', () => {
  const { s } = journey(story, { route: 'west', exit: 'same', style: 'quiet', read: true });
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.crossed, 'West staircase');
  assert.equal(s.routeBack, s.crossed);
  assert.ok(s.actions.includes('Nadine') && s.actions.includes('Rhiannon'));
  assert.ok(s.items.includes('knots') && s.prizes.includes('seal'));
  assert.equal(s.wards.private.help, 2);
  assert.equal(s.wards.private.errors, 0);
  assert.deepEqual(s.wards.private.ticks, s.wards.private.targets);
  assert.ok(s.opened.includes('spiral') && s.opened.includes('lobby'));
});

test('Use all nine signets to break through the central gates and escape a pursuit', () => {
  const { s } = journey(story, { route: 'centre', exit: 'same', style: 'quiet' });
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.crossed, 'Grand staircase');
  assert.equal(s.routeBack, s.crossed);
  assert.equal(s.plan.backup, 'Scatter');
  assert.ok(s.detections > 0 && s.graceUsed);
  assert.deepEqual(new Set(s.actions), new Set(team));
  assert.ok(s.coordinated >= 3);
  assert.ok(s.leaves.guard.muted && !s.leaves.guard.alarmed);
  assert.ok(s.leaves.office.muted && !s.leaves.office.alarmed);
  assert.equal(s.wards.office.help, 1);
  assert.ok(s.read.includes('shift') && s.prizes.includes('garrison'));
});

test('Break through the extra patrols in Squad Challenge with a rally and a second projection', () => {
  const setup: Setup = { ...story, mode: 'challenge', difficulty: 'expert' };
  const { s, restarts } = journey(setup, { route: 'centre', style: 'quiet', exit: 'same' },
    ['concert-Quinn-Heaton', 'door-office']);
  assert.deepEqual(restarts, ['concert-Quinn-Heaton', 'door-office']);
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.guards.length, 11);
  assert.equal(s.limit, 27 * 60);
  assert.ok(s.returned < s.limit && s.graceUsed);
  assert.ok(s.coordinated >= 4);
  assert.ok(s.casts > s.actions.length);
  assert.deepEqual(new Set(s.actions), new Set(team));
});

const wings = [
  ['west', 'West staircase', 'private'],
  ['centre', 'Grand staircase', 'office'],
  ['east', 'Service stair', 'cloak']
] as const;

for (const [route, stairs, entrance] of wings) {
  for (const [exit, escape, door] of wings) {
    if (route === exit) continue;
    test('Enter via the ' + route + ' wing and extract the chart via the ' + exit + ' wing', () => {
      const read = exit === 'centre' || route === 'centre' && exit === 'west';
      const { s } = journey(story, { route, exit, style: 'quiet', read });
      assert.equal(s.won, true);
      assert.equal(s.verdict, 60);
      assert.equal(s.crossed, stairs);
      assert.equal(s.routeBack, escape);
      assert.equal(s.plan.entry.toLowerCase(), route);
      if (route === 'east' && read) {
        assert.equal(s.valve?.frozen, false);
        assert.ok(s.detections > 0);
      }
      assert.equal(s.plan.exit.toLowerCase(), exit);
      assert.ok(s.prizes.includes('map') && s.opened.includes(entrance));
      assert.ok(s.leaves[door].released);
      assert.equal(s.wards[door], undefined);
    });
  }
}

test('Save, reload and finish a time trial at the same time with the same evidence and score', () => {
  const trial: Setup = { ...story, mode: 'trial' };
  const route = { ...east, diversion: true };
  const moments = ['door-east', 'ward', 'file-sealed', 'return', 'roll', 'decision'];
  const normal = journey(trial, route);
  const resumed = journey(trial, route, moments);
  assert.ok(resumed.s.won);
  assert.deepEqual(resumed.restarts, moments);
  assert.equal(resumed.ticks, normal.ticks);
  for (const key of ['alerts', 'detections', 'elapsed', 'returned', 'verdict', 'score', 'items', 'trace', 'actions', 'leaves'] as const) {
    assert.deepEqual(resumed.s[key], normal.s[key], key);
  }
});

test('Corroborate the field return and win without taking the military map', () => {
  const { s } = journey(story, { ...east, objective: 'garrison' });
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.selection, 'garrison');
  assert.equal(s.plan.target, s.selection);
  assert.equal(s.answers, 2);
  assert.equal(s.score, 56);
  assert.ok(s.read.includes('field') && s.read.includes('official'));
  assert.ok(!s.prizes.includes('map') && !s.carrying);
  assert.deepEqual(s.engaged, []);
});

for (const [route, objective, title, value, replies] of [
  ['steel', 'steel', 'flight clasp', 18, 1],
  ['west', 'seal', 'wax seal', 32, 1],
  ['east', 'convoy', 'convoy ledger', 45, 2]
] as const) {
  test('Defend the ' + title + ' correctly and lose to a stronger submission', () => {
    const { s } = journey(story, { route, style: 'quiet', exit: 'same', objective });
    assert.equal(s.won, false);
    assert.equal(s.stage, 'present');
    assert.equal(s.plan.target, objective);
    assert.equal(s.selection, objective);
    assert.equal(s.answers, replies);
    assert.equal(s.verdict, 0);
    assert.equal(s.score, value);
    assert.ok(!s.insights.includes('office'));
    assert.ok(s.returned > 0 && s.returned < s.limit);
  });
}
