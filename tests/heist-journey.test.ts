import assert from 'node:assert/strict';
import test from 'node:test';

import { journey } from '../scripts/heist-journey';
import type { Journey } from '../scripts/heist-player';
import type { Setup } from '../src/contracts';

const story: Setup = { mode: 'story', difficulty: 'standard', seed: 8, rider: 0 };
const east: Journey = { route: 'east', style: 'quiet', exit: 'same' };

test('Retrieve the chart without triggering a single alarm, alert or pursuit', () => {
  const { s, ticks, checkpoints } = journey(story, { ...east, diversion: true });
  assert.equal(s.won, true);
  assert.equal(s.verdict, 60);
  assert.equal(s.alerts, 0);
  assert.equal(s.detections, 0);
  assert.equal(s.knocks, 0);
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

test('Break pursuit with a reserve and still present the evidence', () => {
  const { s } = journey(story, east);
  assert.equal(s.won, true);
  assert.ok(s.detections > 0);
  assert.ok(s.graceUsed);
  assert.ok(s.actions.includes('Imogen'));
  assert.equal(s.verdict, 60);
});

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

test('A clasp is admissible at Battle Brief, but loses to the stronger rival submission', () => {
  const { s } = journey(story, { route: 'steel', style: 'scout' });
  assert.equal(s.won, false);
  assert.equal(s.stage, 'present');
  assert.equal(s.selection, 'steel');
  assert.equal(s.verdict, 0);
  assert.equal(s.score, 18);
  assert.equal(s.detections, 0);
  assert.ok(s.returned > 0 && s.returned < s.limit);
});
