import assert from 'node:assert/strict';
import test from 'node:test';

import { Cadence } from '../src/cadence';

test('A stable lower browser rate preserves detail and recovers when the cap is lifted', () => {
  const rate = new Cadence();
  for (let i = 0; i < 16; i++) rate.observe(i % 7 ? 0.0333 : 0.0667);
  assert.equal(rate.frame(1 / 30), 30);
  assert.equal(rate.frame(1 / 60), 30);
  assert.equal(rate.frame(1 / 30), 30);
  for (let i = 0; i < 5; i++) rate.frame(1 / 60);
  assert.equal(rate.target, 60);
});

test('Interrupted loading, a slow scene or a high refresh rate never set a false low target', () => {
  for (const values of [[0.0167, 0.0333], [0.00833], [0.018, 0.04, 0.12], [0, 0.35]]) {
    const rate = new Cadence();
    for (let i = 0; i < 16; i++) rate.observe(values[i % values.length]);
    for (let i = 0; i < 120; i++) rate.frame(1 / 30);
    assert.equal(rate.target, 60);
  }
});
