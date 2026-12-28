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

test('A lower limit during play needs a steady clock and spare draw time', () => {
  const rate = new Cadence();
  for (let i = 0; i < 60; i++) rate.frame(1 / 60);
  for (let i = 0; i < 20; i++) rate.frame(1 / 30, () => {});
  assert.equal(rate.target, 60);
  for (let i = 0; i < 40; i++) rate.frame(1 / 30, ready => { if (i % 8 === 7) ready(); });
  assert.equal(rate.target, 60);
  for (let i = 0; i < 40; i++) rate.frame(i % 2 ? 0.033 : 0.025, ready => ready());
  assert.equal(rate.target, 60);
  rate.frame(1 / 60);
  for (let i = 0; i < 20; i++) rate.frame([0.033, 0.032, 0.035, 0.034][i % 4], ready => { if (i !== 3) ready(); });
  assert.equal(rate.target, 30);
  for (let i = 0; i < 5; i++) rate.frame(0.017);
  assert.equal(rate.target, 60);
});

test('Late GPU results cannot lower the target after an interruption', () => {
  const rate = new Cadence();
  const late: (() => void)[] = [];
  for (let i = 0; i < 16; i++) rate.frame(1 / 30, ready => late.push(ready));
  rate.frame(0.15);
  for (let i = 0; i < 20; i++) {
    rate.frame(1 / 30, () => {});
    if (i === 7) for (const ready of late) ready();
  }
  assert.equal(rate.target, 60);
});

test('A changed display can move between 60, 40 and 30 Hz', () => {
  const rate = new Cadence();
  for (const fps of [40, 30, 40, 60]) {
    for (let i = 0; i < 24; i++) rate.frame(1 / fps, ready => ready());
    assert.equal(rate.target, fps);
  }
  for (let i = 0; i < 60; i++) rate.frame(1 / 120, () => assert.fail('Unnecessary GPU check'));
});
