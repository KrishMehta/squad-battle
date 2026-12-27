import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { RaceTerrain } from '../src/race/terrain';
import { advance, flight, idle } from '../src/sim/flight';
import { Ground } from '../src/sim/land';

const samples = (name: string) => new Int16Array(new Uint8Array(readFileSync('public/world/' + name + '.bin')).buffer);
const basin = new Ground(samples('valley'));
const alpine = samples('relief');
const land = new RaceTerrain(basin, alpine);

test('The summit uses the same near ground as the title and the academy', () => {
  assert.throws(() => new RaceTerrain(basin, new Int16Array(2)), /elevations/);
  for (const x of [-620, -26, 0, 390, 618]) {
    for (const z of [-552, -123, 0, 332, 621]) {
      assert.equal(land.earth(x, z), basin.top(x, z));
      if (land.foundations.every(w => Math.hypot(x - w.x, z - w.z) > w.foot)) {
        assert.equal(land.top(x, z), basin.top(x, z));
      }
    }
  }
});

test('The extended flight area collides with the alpine grid, including sector seams', () => {
  const row = 60;
  const r = 970 + row * 2130 / 128;
  for (let sector = 0; sector < 6; sector++) {
    for (const i of [0, 32, 80, 128, 208, 256]) {
      const theta = Math.PI * ((sector + i / 256) / 3 - 1 / 9);
      const expected = alpine[(sector * 129 + row) * 257 + i] / 16;
      assert.ok(Math.abs(land.top(r * Math.sin(theta), -r * Math.cos(theta)) - expected) < 1e-7);
    }
  }
});

test('Alpine bounds leave the original training envelope unchanged', () => {
  const at = { x: 0, y: 370, z: -1100 };
  const low = flight(0, at), high = flight(0, at);
  for (let n = 0; n < 35; n++) {
    advance(low, { ...idle, lift: 1 }, land);
    advance(high, { ...idle, lift: 1 }, land, 1 / 120, { radius: 1970, ceiling: 565 });
  }
  assert.equal(low.edge, true);
  assert.equal(high.edge, false);
  assert.ok(high.y > at.y && low.y < at.y);
});

test('The watch walls and rocky spurs extend the flight surface down to the valley', () => {
  for (const w of land.foundations) {
    assert.equal(land.top(w.x, w.z), w.y);
    assert.ok(w.foot > w.lip && w.lip > w.radius);
    assert.ok(w.ledge < w.y && w.ledge > w.base);
    assert.ok(land.top(w.x + w.radius + 0.02, w.z) >= w.ledge);
    assert.ok(land.top(w.x + w.radius + 0.02, w.z, 1) >= w.y);
  }
});

test('Alpine trees only take root below both levels of terrain detail', () => {
  assert.equal(land.root(0, 0), undefined);
  assert.equal(land.root(3300, 80), undefined);
  let count = 0;
  for (let j = 0; j < 100; j++) {
    const a = j * 2 * Math.PI / 100;
    for (const r of [1110, 1280, 1510, 1690, 1830]) {
      const x = r * Math.cos(a), z = r * Math.sin(a);
      const root = land.root(x, z);
      if (root == null) continue;
      const d = land.earth(x, z) - root;
      assert.ok(d >= 0 && d <= 2.1);
      count++;
    }
  }
  assert.ok(count > 40);
});
