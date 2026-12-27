import assert from 'node:assert/strict';
import test from 'node:test';

import { Navigator, straight } from '../src/heist/navigation';
import { byDoor, chambers, doors, floorY, openings, spot } from '../src/heist/plan';
import { distance, openFloor, shutDoors, trace } from '../src/heist/space';

test('Each portal connects adjacent rooms at the same elevation', () => {
  assert.equal(chambers.length, 26);
  for (const o of openings) {
    assert.ok(openFloor(o.x, o.z), o.id);
    for (const dir of [1, -1]) {
      const x = o.x + (o.side ? dir : 0), z = o.z + (o.side ? 0 : dir);
      assert.equal(floorY(x, z), o.y, o.id);
    }
  }
});

test('A cracked door gives a sightline but leaves too little room for the player', () => {
  const d = shutDoors(), o = byDoor.office;
  const a = spot(0.33, -104, 1.5), b = spot(1.7, -108, 1.5);
  assert.ok(trace(a, b, d) < 0.6);
  d.office.open = 0.16;
  assert.ok(trace(a, b, d) >= 0.99);
  assert.equal(straight(a, b, d), false);
  d.office.open = 1;
  assert.equal(straight(spot(0, -105), spot(0, -108), d), true);
  assert.ok(trace(spot(2, -105, 1.7), spot(2, -107, 1.7), d, 0.14) < 0.5);
  assert.ok(openFloor(o.x, o.z, d));
});

test('The three locked wards fully enclose the office', () => {
  const d = shutDoors();
  for (const o of doors) if (o.lock !== 'ward') d[o.id].open = 1;
  const nav = new Navigator(d);
  assert.equal(nav.path(spot(0, -100), spot(0, -116)).length, 0);
});

for (const route of [
  ['library', 'west', 'records', 'spiral', 'aides', 'lobby', 'private'],
  ['guard', 'office'],
  ['armoury', 'east', 'dispatch', 'servants', 'signal', 'passage', 'cloak']
]) test('Walk the ' + route[0] + ' route in both directions without crossing obstacles', () => {
  const d = shutDoors();
  const nav = new Navigator(d);
  for (const id of route) d[id].open = 1;
  nav.refresh();
  for (const [start, finish] of [[spot(0, 101.6), spot(0, -115)], [spot(0, -115), spot(34, 77)]]) {
    const path = nav.path(start, finish);
    assert.ok(path.length > 12);
    let p = start;
    for (const q of path) {
      assert.ok(straight(p, q, d, 0.31), JSON.stringify([p, q]));
      assert.ok(Math.abs(q.y - p.y) < distance(p, q) * 0.5 + 0.05);
      p = q;
    }
    assert.ok(distance(p, finish) < 0.6);
  }
});
