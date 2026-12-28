import assert from 'node:assert/strict';
import test from 'node:test';

import { Frame } from '../src/heist/craft';
import { Batch } from '../src/scene/kit';

test('Coincident rod endpoints do not put unlit discs into a furniture batch', () => {
  const batch = new Batch();
  const table = new Frame(batch, 0, 0, 97, Math.PI / 2);
  table.rod('brass', [0, 0, 0], [0, 0.12, 0], 0.04);
  const brass = batch.streams.get('brass')!;
  const count = brass.index.length;
  assert.ok(count > 0);
  table.rod('brass', [0, 0.12, 0], [0, 0.12, 0], 0.008);
  table.rod('leaf', [0.06, 0.222, 0], [0.06, 0.222, 0], 0.008, 0xe5d4b9, 4, 0.36);
  assert.equal(brass.index.length, count);
  assert.equal(batch.streams.has('leaf'), false);
  // Keep the thin shaft and its taper.
  table.rod('leaf', [0, 0.13, 0], [0.218, 0.578, 0], 0.005, 0xe5d4b9, 6, 0.39);
  const { nrm } = batch.streams.get('leaf')!;
  for (let i = 0; i < nrm.length; i += 3) {
    assert.ok(Math.abs(Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) - 1) < 1e-6);
  }
});
