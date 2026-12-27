// node --import tsx scripts/patrol-check.mjs challenge
// Replays recorded approaches through the normal controller. No game clock,
// guard, lock or outcome is written by this script.
import assert from 'node:assert/strict';

import { newRun } from '../src/campaign.ts';
import { ticks as ringSize } from '../src/heist/locks.ts';
import { watch } from '../src/heist/watch.ts';
import { journey } from './heist-journey.ts';

const mode = process.argv[2];
assert.ok(mode === 'trial' || mode === 'challenge', 'Choose trial or challenge');
const hard = mode === 'challenge';
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const lcm = (a, b) => a * b / gcd(a, b);
const guards = watch(0, hard);
const patrols = guards.map(g => g.patrol.length).reduce(lcm, 2);
// The seed chooses direction, waypoint, ward targets, three ring offsets
// and the translation and rotation of the classroom chart.
const period = [ringSize, 5, 2, 4, 3].reduce(lcm, patrols);
const reload = ['ward', 'door-cloak', 'door-office', 'file-sealed', 'roll', 'argument-0', 'decision'];

// Seconds in cover before crossing the landing. Orr and Ward have six and
// seven stops. A few crossings also depend on the outer guards or lock.
const crossing = [97, 80, 94, 55, 80, 10, 100, 25, 0, 41, 60, 25, 100, 72,
  1, 45, 60, 110, 9, 80, 100, 55, 60, 103, 9, 80, 100, 38,
  28, 55, 13, 21, 94, 9.5, 28, 25, 100, 89, 0, 40, 80, 25];

function approach(seed) {
  if (!hard) {
    const observeCrossing = seed % 30 === 23 || seed % 30 === 28 ? 1 : 0;
    return { route: 'east', exit: 'east', diversion: true, observeCrossing };
  }
  const position = seed % crossing.length;
  const secondTurn = { 43: 22, 45: 47, 49: 80 };
  const observeCrossing = seed % 210 === 114 ? 109 : secondTurn[seed % 84] ?? crossing[position];
  return { route: 'centre', exit: 'centre', observeCrossing, observeGallery: position === 27 ? 8 : 0 };
}

const selected = process.argv.slice(3).map(Number);
const seeds = selected.length ? selected : Array.from({ length: period }, (_, i) => i);
console.log(mode, patrols, 'patrol arrangements,', period, 'patrol and puzzle combinations');
let wins = 0;
for (const seed of seeds) {
  assert.ok(Number.isSafeInteger(seed) && seed >= 0);
  try {
    const setup = newRun(mode, 'heist', 0, hard ? 'expert' : 'standard', seed);
    const { s, checkpoints, restarts } = journey(setup, approach(seed), reload);
    assert.ok(s.won, s.end + ' in ' + s.stage);
    assert.ok(s.returned > 0 && s.returned < s.limit);
    assert.equal(s.selection, 'map');
    assert.equal(s.verdict, 60);
    assert.deepEqual(checkpoints, ['scout', 'infiltration', 'study', 'escape']);
    assert.equal(restarts.length, 6);
    wins++;
  } catch (e) {
    console.error('Seed', seed, e.message);
    process.exitCode = 1;
  }
  if (wins && wins % 42 === 0) console.log(wins, 'successful returns');
}
console.log(mode, wins + '/' + seeds.length, 'won');
