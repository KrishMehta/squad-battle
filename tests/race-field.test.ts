import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { Field } from '../src/race/field';
import { crossing, finish, legs, length, progress } from '../src/race/route';
import { bridgeHit, RaceTerrain } from '../src/race/terrain';
import { mix } from '../src/sim/course';
import { distance, Ground, translate } from '../src/sim/land';

const samples = (name: string) => new Int16Array(new Uint8Array(readFileSync('public/world/' + name + '.bin')).buffer);
const land = new RaceTerrain(new Ground(samples('valley')), samples('relief'));

test('Both lines clear the valley and alpine terrain and join at the next marker', () => {
  assert.ok(length > 16000 && length < 18000);
  let cuts = 0;
  for (const [i, leg] of legs.entries()) {
    if (i === 0) continue;
    const previous = legs[i - 1].outside;
    for (const gate of [leg.outside, leg.cut]) {
      if (!gate) continue;
      assert.equal(progress(gate, gate, previous), leg.distance);
      assert.equal(progress(previous, gate, previous), legs[i - 1].distance);
      const point = translate(gate, gate.yaw, -10, 11, 3);
      const { depth, right, rise } = crossing(point, gate);
      assert.ok(Math.abs(depth + 10) + Math.abs(right - 11) < 1e-9);
      assert.equal(rise, 3);
      if (gate.inside) {
        cuts++;
        const next = legs[i + 1].outside;
        const detour = distance(previous, gate) + distance(gate, next);
        assert.ok(detour < legs[i + 1].distance - legs[i - 1].distance, 'Long cut at ' + i);
      }
      for (const end of [previous, legs[i + 1]?.outside]) {
        if (!end) continue;
        for (let k = 0; k <= 100; k++) {
          const s = k / 100;
          const h = land.top(mix(gate.x, end.x, s), mix(gate.z, end.z, s));
          assert.ok(mix(gate.y, end.y, s) - h > 18, 'Terrain strike at ' + i);
        }
      }
    }
  }
  assert.equal(cuts, 7);
});

test('All 24 places are attainable and replaying a saved heat preserves the field and wake', () => {
  const field = new Field(413, 0, 0), second = new Field(413, 0, 0);
  const f = { ...legs[4].outside, yaw: 1.1 };
  assert.equal(field.place(400, length), 1);
  assert.equal(field.place(1000, length), 24);
  let previous = 0;
  for (let t = 0; t <= 980; t += 0.25) {
    const position = field.place(t, legs[finish].distance);
    assert.ok(position >= previous);
    previous = position;
    field.locate(t, f, land);
    for (const p of field.positions) {
      if (p.active) assert.ok(p.y > land.top(p.x, p.z));
    }
  }
  assert.equal(field.locate(285, f, land), second.locate(285, f, land));
  assert.deepEqual(field.positions, second.positions);
});

test('Every selectable rider is unique within the visible heat', () => {
  for (let i = 0; i <= 10; i++) {
    const { positions } = new Field(1, i, 0);
    assert.equal(new Set([i, ...positions.map(p => p.model)]).size, positions.length + 1);
  }
});

test('Passing rivals keep room for the saddle and avoid the underside of the arch', () => {
  for (const seed of [1, 145, 903]) {
    const field = new Field(seed, 0, 0);
    const at = { ...legs[1].outside };
    for (let t = 0; t <= 750; t += 0.2) {
      const u = Math.min(t * finish / 680, finish);
      const a = legs[Math.floor(u)].outside, b = legs[Math.ceil(u)].outside;
      at.x = mix(a.x, b.x, u % 1);
      at.y = mix(a.y, b.y, u % 1);
      at.z = mix(a.z, b.z, u % 1);
      field.locate(t, at, land);
      for (const [j, rival] of field.positions.entries()) {
        if (!rival.active) continue;
        assert.ok(distance(at, rival) > 8, 'Saddle blocked at ' + t);
        assert.ok(!bridgeHit(rival.x, rival.y, rival.z, 3.6), 'Rival hit the arch at ' + t);
        for (let k = 0; k < j; k++) {
          const lead = field.positions[k];
          if (lead.active) assert.ok(distance(rival, lead) > 7, 'Rivals overlap at ' + t);
        }
      }
    }
  }
});
