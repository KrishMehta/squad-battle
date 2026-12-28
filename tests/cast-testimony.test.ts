import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput } from '../src/contracts';
import { frontRow, testimony } from '../src/heist/cast/witness';
import { Mission } from '../src/heist/mission';
import { present } from '../src/heist/presentation';
import { distance, openFloor } from '../src/heist/space';

const setup = { seed: 8, mode: 'story', rider: 0, difficulty: 'standard' } as const;
const frame = 1 / 60;

function hearing() {
  const m = new Mission(setup);
  m.s.prizes.push('map');
  m.s.recon.proven = [0, 1, 2];
  assert.ok(present(m.s, 'map', m.field));
  for (let i = 0; i < 4; i++) m.choose('next');
  m.choose('offer');
  return m;
}

test('An objection and the answering cadet resume on the same step', () => {
  const m = hearing();
  m.choose('answer/1');
  m.choose('answer/1');
  const input = idleInput();
  for (let i = 0; i < 48; i++) m.step(frame, input);
  assert.equal(m.s.page, 'witness');
  const before = testimony(m.s)!;
  assert.equal(m.s.mates[before.index].name, 'Liam');
  assert.ok(before.speed > 0);
  const restored = new Mission({ ...setup, restored: m.save() });
  assert.deepEqual(testimony(restored.s), before);
  for (const game of [m, restored]) {
    game.choose('witness/call');
    assert.equal(game.s.page, 'case');
    for (let i = 0; i < 118; i++) game.step(frame, input);
  }
  assert.ok(testimony(m.s)!.speaking > 0);
  const replay = new Mission({ ...setup, restored: restored.save() });
  assert.deepEqual(testimony(replay.s), testimony(m.s));
  replay.choose('answer/2');
  assert.equal(replay.s.verdict, 60);
});

test('Witnesses share the aisle without blocking the next answer or crossing the benches', () => {
  const m = hearing();
  const { s } = m;
  for (const answer of [0, 1, 0]) {
    m.choose('answer/' + answer);
    assert.equal(s.page, 'witness');
    m.choose('witness/call');
  }
  assert.equal(s.page, 'judgement');
  assert.equal(s.verdict, 60);
  const order = new Set<string>();
  const positions = [0, 1, 2].map(frontRow);
  for (let k = 0; k < 24 * 60; k++) {
    const cue = testimony({ ...s, elapsed: s.elapsed + k * frame });
    for (let i = 0; i < 3; i++) {
      const pos = cue?.index === i ? cue.pos : frontRow(i);
      assert.ok(distance(positions[i], pos) < 0.066);
      assert.ok(openFloor(pos.x, pos.z, s.leaves, 0.25));
      positions[i] = pos;
      for (let j = 0; j < i; j++) assert.ok(distance(pos, positions[j]) > 0.54);
    }
    if (cue && cue.speaking > 0 && cue.speaking < 2.57) {
      assert.equal(cue.speed, 0);
      order.add(s.mates[cue.index].name);
    }
  }
  assert.deepEqual([...order], ['Imogen', 'Liam', 'Rhiannon']);
  assert.deepEqual(positions, [0, 1, 2].map(frontRow));
});

test('Standing by a disputed answer recalls the witness without supplying proof', () => {
  const m = hearing();
  const input = idleInput();
  m.choose('answer/0');
  for (let i = 0; i < 29; i++) m.step(frame, input);
  const before = testimony(m.s)!;
  m.choose('witness/stand');
  assert.deepEqual(testimony(m.s)!.pos, before.pos);
  for (let i = 0; i < 60; i++) m.step(frame, input);
  assert.equal(testimony(m.s), undefined);
  assert.deepEqual(m.s.recon.witnesses, []);
  m.choose('answer/0');
  m.choose('answer/2');
  assert.equal(m.s.verdict, 0);
});
