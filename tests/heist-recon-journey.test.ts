import assert from 'node:assert/strict';
import test from 'node:test';

import { journey } from '../scripts/heist-journey';
import type { Setup } from '../src/contracts';
import { team } from '../src/heist/squad';

const story: Setup = { mode: 'story', difficulty: 'standard', seed: 8, rider: 0 };

test('Scout all three floors, stage the watch relief, switch the maps and defend the reports', t => {
  const reports: string[][] = [];
  const { s, phaseTicks, ticks, checkpoints } = journey(story, { recon: true }, [], (state, command) => {
    if (command.frame === 'listen') assert.equal(state.line.by, 'Off-duty guards');
    if (command.frame === 'sealed-relief') {
      assert.equal(state.recon.relief, 'ready');
      assert.deepEqual(state.recon.taken, []);
      assert.equal(state.carrying, false);
    }
    if (command.frame?.startsWith('pair-')) reports.push([...state.recon.documents]);
    if (command.frame === 'replacement') {
      assert.ok(state.recon.fitted && !state.recon.swapped);
      assert.deepEqual(state.engaged, []);
    }
    if (command.frame === 'roll') {
      assert.ok(state.carrying && state.recon.swapped);
      assert.equal(state.alarm, 0);
      assert.equal(state.recon.relief, 'sent');
      assert.deepEqual(state.recon.taken, ['Dale', 'Venn']);
    }
    if (command.frame === 'objection') {
      assert.equal(state.page, 'witness');
      assert.equal(state.recon.disputed, 2);
      assert.equal(state.answers, 1);
    }
  });
  assert.equal(s.recon.lead, 'all');
  assert.deepEqual(s.recon.consulted, team);
  for (const id of ['decree', 'watchlist', 'rumour', 'wax', 'teaching', 'clasp', 'familypost']) {
    assert.ok(s.read.includes(id), id);
  }
  assert.deepEqual(reports, [['bulletin', 'field'], ['convoy', 'sealed'], ['stamp', 'chimes']]);
  assert.deepEqual(s.recon.proven, [0, 1, 2]);
  assert.deepEqual(s.recon.witnesses, [2]);
  assert.ok(s.recon.watched.length > 0);
  assert.deepEqual(new Set(s.actions), new Set(team));
  assert.deepEqual(s.trace, [8, 7, 6]);
  assert.deepEqual(s.engaged, [0, 1]);
  assert.ok(s.support && s.carrying && s.recon.swapped);
  assert.equal(s.selection, 'map');
  assert.equal(s.answers, 3);
  assert.equal(s.verdict, 60);
  assert.equal(s.won, true);
  assert.deepEqual(checkpoints, ['scout', 'infiltration', 'study', 'escape']);
  assert.ok(s.returned < s.limit);
  assert.equal(Object.values(phaseTicks).reduce((a, b) => a + b), ticks);
  assert.ok(Math.abs(ticks / 120 - s.elapsed) < 1e-6);
  const phases = Object.entries(phaseTicks).map(([name, n]) => name + ' ' + (n / 120).toFixed(1) + ' s');
  t.diagnostic('Full reconnaissance at 180 wpm · ' + phases.join(' · ') + ' · total ' + s.elapsed.toFixed(1) + ' s');
});

test('Restore a full reconnaissance run during planning, research, the map switch and an objection', () => {
  const moments = ['advice-Heaton', 'listen', 'sealed-relief', 'pair-1', 'deduce-2',
    'fit-chart', 'replacement', 'roll', 'objection'];
  const expected = journey(story, { recon: true });
  const resumed = journey(story, { recon: true }, moments);
  assert.deepEqual(resumed.restarts, moments);
  assert.ok(resumed.s.won);
  assert.deepEqual(resumed.phaseTicks, expected.phaseTicks);
  assert.deepEqual(resumed.s.recon, expected.s.recon);
  assert.deepEqual(resumed.s.items, expected.s.items);
  assert.equal(resumed.s.score, expected.s.score);
});

// Changing reading pace changes where the patrols meet us. Use the private
// entrance to avoid doubling back across the patrol in the command gallery.
for (const readingWpm of [150, 165, 180, 195, 210]) {
  test('Reach the tower through the private entrance while reading at ' + readingWpm + ' wpm', t => {
    const { s } = journey(story, { recon: 'private', readingWpm });
    assert.ok(s.won && s.carrying && s.recon.swapped);
    assert.deepEqual(s.recon.proven, [0, 1, 2]);
    assert.deepEqual(s.recon.witnesses, [2]);
    assert.deepEqual(s.recon.taken, ['Dale', 'Venn']);
    assert.ok(s.opened.includes('lobby') && s.opened.includes('private'));
    assert.equal(s.wards.private.help, 2);
    assert.equal(s.wards.cloak, undefined);
    assert.ok(s.insights.indexOf('office') < s.insights.indexOf('signal'));
    t.diagnostic('Private entrance · ' + s.elapsed.toFixed(1) + ' s · ' + s.detections + ' detections');
  });
}
