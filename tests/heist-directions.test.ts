import assert from 'node:assert/strict';
import test from 'node:test';

import { course, destination, objective, returning, routeTo } from '../src/heist/directions';
import { dossier, podium } from '../src/heist/intelligence';
import { entrant } from '../src/heist/motion';
import { pageFor } from '../src/heist/pages';
import { chamber, chambers, spot, type Chamber } from '../src/heist/plan';
import { routes } from '../src/heist/squad';
import { start } from '../src/heist/state';

const newState = () => start({ mode: 'story', difficulty: 'standard', rider: 0, seed: 8 });
const middle = (r: Chamber) => spot((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);

test('Every room can be reached when the route is recomputed just beyond each doorway', () => {
  for (const route of routes) for (const from of chambers) for (const to of chambers) {
    const seen = new Set<string>();
    let p = middle(from);
    while (chamber(p.x, p.z) !== to) {
      const next = routeTo(p, middle(to), route)[0];
      assert.ok(next);
      const { gate, to: r } = next;
      assert.ok(!seen.has(r.id), [from.id, to.id, route, gate.id].join(' '));
      seen.add(r.id);
      p = spot(gate.x + (gate.side ? r.x0 === gate.x ? 0.8 : -0.8 : 0),
        gate.z + (gate.side ? 0 : r.z0 === gate.z ? 0.8 : -0.8));
      assert.equal(chamber(p.x, p.z), r);
    }
  }
});

test('Entrance and exit markers follow the selected stairs, not a distant office through a wall', () => {
  const s = newState();
  s.plan.set = true;
  s.recon.lead = 'direct';
  for (const way of routes) {
    s.plan.entry = s.plan.exit = way;
    s.player = entrant();
    s.carrying = false;
    const stairs = way === 'West' ? ['west', 'spiral', 'private'] :
      way === 'East' ? ['east', 'servants', 'cloak'] : ['grand', 'honour', 'office'];
    const entry = course(s).path.map(v => v.gate.id);
    for (const id of stairs) assert.ok(entry.includes(id));
    s.player = entrant(1, -113);
    s.carrying = true;
    const exit = course(s).path.map(v => v.gate.id);
    for (const id of stairs) assert.ok(exit.includes(id));
  }
});

test('The gallery fork follows the plan until the squad reaches the unlocked main door', () => {
  const s = newState();
  s.plan.set = true;
  s.insights.push('gallery');
  s.items.push('stamp', 'chimes');
  assert.equal(objective(s)[1], dossier.familypost);
  for (const [way, entrance] of [['West', 'aides'], ['East', 'signal'], ['Centre', 'office']] as const) {
    s.plan.entry = way;
    s.leaves.office.released = false;
    s.leaves.office.open = 0;
    s.player = entrant(0, -104.5);
    assert.equal(course(s).path[0].gate.id, entrance);
    s.leaves.office.released = true;
    s.leaves.office.frozen = 5;
    assert.equal(course(s).path[0].gate.id, entrance);
    s.leaves.office.frozen = 0;
    assert.equal(destination(s)[0], 'Enter the General’s office');
    s.leaves.office.open = 1;
    assert.deepEqual(course(s).path.map(link => link.gate.id), ['office']);
    s.player = entrant(0, -100);
    assert.equal(course(s).path[0].gate.id, entrance);
  }
});

test('The map and HUD point at the local key or valve until the gate can be opened', () => {
  for (const [way, gate, item, x, z] of [
    ['West', 'west', 'key', -43, -4],
    ['East', 'east', 'pump', 44, -5],
    ['East', 'servants', 'requisition', 40, -64]
  ] as const) {
    const s = newState();
    s.plan.set = true;
    s.plan.entry = way;
    s.recon.lead = 'direct';
    s.player = entrant(x, z);
    const map = course(s);
    assert.equal(map.goal[1], dossier[item]);
    assert.deepEqual(map.goal, destination(s));
    s.page = 'map';
    assert.equal(pageFor(s)?.body, map.goal[0]);
    assert.deepEqual(map.path, []);
    assert.equal(objective(s)[1], dossier.official);
    s.items.push(item);
    assert.equal(course(s).path[0].gate.id, gate);
    assert.deepEqual(course(s).goal, objective(s));
    assert.equal(pageFor(s)?.body, objective(s)[0]);
    s.items.pop();
    s.leaves[gate].released = true;
    assert.equal(course(s).path[0].gate.id, gate);
    assert.deepEqual(course(s).goal, objective(s));
  }
});

test('A report needs corroboration and the two smaller office prizes lead up the right staircase', () => {
  const s = newState();
  s.plan.set = true;
  s.plan.target = 'garrison';
  s.player = entrant(1, -115);
  s.prizes.push('garrison');
  s.items.push('field');
  assert.equal(returning(s), false);
  assert.equal(destination(s)[1], dossier.official);
  s.items.push('bulletin');
  assert.ok(returning(s));
  assert.equal(objective(s)[1], podium);
  for (const [target, room] of [['convoy', 'dispatch'], ['seal', 'records']] as const) {
    s.plan.target = target;
    s.player = entrant(0, 61);
    const { path } = course(s);
    assert.equal(path.at(-1)?.to.id, room);
    assert.equal(destination(s)[1].z, 54);
    assert.ok(path.some(v => v.to.room === 'stairs'));
  }
});
