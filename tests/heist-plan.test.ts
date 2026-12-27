import assert from 'node:assert/strict';
import test from 'node:test';

import { mapPoint, mapX, mapY, rallyPoint, routeKey } from '../src/heist/campus';
import { chamber, chambers, props, spot } from '../src/heist/plan';
import { distance, openFloor, shutDoors } from '../src/heist/space';

test('Each chamber maps back to the same position on the command plan', () => {
  for (const room of chambers) {
    const x = (room.x0 + room.x1) / 2, z = (room.z0 + room.z1) / 2;
    const u = mapX(x) / 1400, v = mapY(z) / 920;
    const point = mapPoint(u, v);
    assert.ok(point);
    assert.equal(chamber(point.x, point.z), room);
    assert.ok(distance(point, { x, z }) < 1e-10);
    assert.equal(routeKey(u, v), undefined);
  }
  assert.equal(mapPoint(0, 1), undefined);
  assert.equal(routeKey(1240 / 1400, 256 / 920), 'entry');
  assert.equal(routeKey(1240 / 1400, 504 / 920), 'exit');
  assert.equal(routeKey(1240 / 1400, 553 / 920), undefined);
});

test('Orders on furniture and pillars land beside them in the same room', () => {
  const leaves = shutDoors();
  for (const object of props.filter(p => ['desk', 'pillar', 'bookcase'].includes(p.kind))) {
    const { x, z } = object;
    const point = rallyPoint(x, z, leaves);
    assert.ok(point, object.kind + ' at ' + x + ', ' + z);
    assert.ok(openFloor(point.x, point.z, leaves));
    assert.equal(chamber(point.x, point.z), chamber(x, z));
    assert.ok(distance(point, object) <= 3.37);
  }
  assert.deepEqual(rallyPoint(0, -115, leaves), spot(0, -115));
  assert.equal(rallyPoint(-68, 40, leaves), undefined);
});
