import assert from 'node:assert/strict';
import test from 'node:test';

import { dossier, pins } from '../src/heist/intelligence';
import { entrant } from '../src/heist/motion';
import { mobile, swingDoors, type Field } from '../src/heist/movement';
import { Navigator } from '../src/heist/navigation';
import { byDoor, spot } from '../src/heist/plan';
import { bearer, burden, coordinate, deploy, instruct, join, mate, release, team, waiting } from '../src/heist/squad';
import { start } from '../src/heist/state';
import { distance, latch } from '../src/heist/space';

function operations() {
  const s = start({ mode: 'story', seed: 61, difficulty: 'standard', rider: 0 });
  s.plan.set = true;
  const field: Field = { nav: new Navigator(s.leaves), cue() {}, say() {}, noise() {} };
  const run = (time: number) => {
    for (let i = 0; i < time * 20; i++) {
      s.time += 0.05;
      coordinate(s, 0.05, field);
      if (swingDoors(0.05, s.leaves, [s.player, ...s.mates])) field.nav.refresh();
    }
  };
  return { s, field, run };
}

test('Cadets take assigned positions and accept changes across connected rooms', () => {
  const { s, field, run } = operations();
  s.plan.entry = 'East';
  deploy(s, field);
  run(26);
  assert.ok(distance(mate(s, 'Liam'), spot(44, 58)) < 2);
  assert.ok(distance(mate(s, 'Heaton'), spot(44, 58)) < 2);
  assert.equal(mate(s, 'Ridoc').order, 'wait');
  join(s, field);
  run(24);
  for (const c of s.mates) {
    assert.equal(c.order, 'follow');
    assert.ok(distance(s.player, c) < 10, JSON.stringify([c.name, c.x, c.z, c.path]));
  }
});

test('An unweaver, metal wielder and projection stage three separate actions before a single signal', () => {
  const { s, field, run } = operations();
  s.player = entrant(0, -103);
  const aim = { door: 'office', point: latch(byDoor.office, 0) };
  s.items.push('knots');
  Object.assign(mate(s, 'Nadine'), mobile(0, -104.7));
  Object.assign(mate(s, 'Sawyer'), mobile(1.5, -104.5));
  Object.assign(mate(s, 'Quinn'), mobile(-10, -99));
  Object.assign(s.guards[7], mobile(5, -100));
  for (const name of ['Nadine', 'Sawyer'] as const) assert.ok(instruct(s, field, name, 'stage', aim));
  assert.ok(instruct(s, field, 'Quinn', 'stage', { point: spot(11, -101) }));
  run(4);
  assert.equal(s.casts, 0);
  assert.equal(waiting(s).length, 3);
  assert.ok(release(s, field));
  run(3);
  assert.equal(s.casts, 3);
  assert.equal(s.coordinated, 1);
  assert.ok(s.decoy);
  assert.equal(s.leaves.office.muted, true);
  assert.equal(s.leaves.office.released, false);
  assert.equal(s.slack.office, 2);
  assert.equal(instruct(s, field, 'Quinn', 'cast', { point: spot(4, -100) }), false);
});

test('Farsight needs a sightline and a lookout cannot see through a closed leaf', () => {
  const { s, field, run } = operations();
  Object.assign(mate(s, 'Liam'), mobile(0, -101));
  Object.assign(s.guards[7], mobile(2, -99));
  Object.assign(s.guards[6], mobile(0, -110));
  instruct(s, field, 'Liam', 'cast', { point: spot(2, -99) });
  run(2);
  assert.ok(s.markedGuards.Captain > s.time);
  assert.equal(s.markedGuards.Enna, undefined);
});

test('Distance and the ward separate a cadet until someone opens the route', () => {
  const { s, field, run } = operations();
  const c = mate(s, 'Rhiannon');
  s.player = entrant(5, -117);
  Object.assign(c, mobile(1.4, -100));
  const aim = { point: pins[1], pin: 1 };
  instruct(s, field, c.name, 'cast', aim);
  run(4);
  assert.equal(c.blocked, true);
  assert.equal(s.engaged.length, 0);
  s.leaves.office.released = true;
  field.nav.refresh();
  run(12);
  assert.deepEqual(s.engaged, [1]);
  run(5);
  assert.equal(bearer(s), c);
  s.carrying = true;
  assert.ok(burden(s) < 1);
  assert.ok(instruct(s, field, c.name, 'cast', { point: s.player }));
  run(3);
  assert.ok(s.assist > 0);
  assert.ok(burden(s) < 0.5);
});

test('Retrieval draws an object, ice cools a latch and a wind darkens a room', () => {
  const { s, field, run } = operations();
  s.player = entrant(44, -5);
  Object.assign(mate(s, 'Rhiannon'), mobile(42, 4));
  Object.assign(mate(s, 'Ridoc'), mobile(44, -8));
  Object.assign(mate(s, 'Emery'), mobile(43, 2));
  instruct(s, field, 'Rhiannon', 'cast', { point: dossier.watchlist, file: 'watchlist' });
  instruct(s, field, 'Ridoc', 'cast', { point: latch(byDoor.east, 0), door: 'east' });
  instruct(s, field, 'Emery', 'cast', { point: spot(44, 0) });
  run(5);
  assert.equal(s.leaves.east.released, true);
  assert.equal(s.pending, 'watchlist');
  assert.equal(s.extinguished.length, 1);
  assert.ok(s.wind > 22);
});

test('Rally refreshes nearby allies while close memory manipulation leaves other witnesses intact', () => {
  const { s, field, run } = operations();
  s.player = entrant(0, -99);
  for (const [i, c] of s.mates.entries()) Object.assign(c, mobile(i - 5, -101));
  Object.assign(s.guards[7], mobile(-6, -101), { suspicion: 1 });
  s.guards[6].suspicion = 1;
  for (const name of team.slice(2, 7)) mate(s, name).reserve = 0.13;
  instruct(s, field, 'Imogen', 'cast', { point: s.guards[7], guard: 'Captain' });
  instruct(s, field, 'Heaton', 'cast', { point: s.player });
  run(4);
  assert.equal(s.guards[7].mode, 'dazed');
  assert.equal(s.guards[6].suspicion, 1);
  assert.ok(mate(s, 'Sawyer').reserve > 0.45);
});

test('Nadine approaches each closed ward from the side signalled by the player', () => {
  for (const [id, x, z, cx, cz] of [
    ['private', -10.7, -118.9, -13.34, -116.54], ['cloak', 10.56, -110, 14.3, -114.17],
    ['office', 0, -104.57, 2, -98.5]
  ] as const) {
    const { s, field, run } = operations();
    s.player = entrant(x, z);
    const c = mate(s, 'Nadine');
    Object.assign(c, mobile(cx, cz));
    instruct(s, field, c.name, 'cast', { point: latch(byDoor[id], 0), door: id });
    run(7);
    assert.equal(s.slack[id], 1, JSON.stringify([id, c.x, c.z, c.blocked]));
    assert.equal(s.leaves[id].released, false);
  }
});
