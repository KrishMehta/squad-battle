import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { movements, Score } from '../src/audio/score';

test('each orchestral movement includes the full stereo recording at 32 kHz', () => {
  for (const [name, seconds] of Object.entries(movements)) {
    const mp3 = readFileSync('src/audio/' + name + '.mp3');
    const frame = mp3.indexOf(Buffer.from([0xff, 0xfb]));
    assert.ok(frame >= 0);
    assert.equal((mp3[frame + 2] >> 2) & 3, 2, name);
    assert.notEqual(mp3[frame + 3] >> 6, 3, name);
    const index = frame + 36;
    assert.equal(mp3.toString('ascii', index, index + 4), 'Xing');
    assert.equal(mp3.readUInt32BE(index + 12), mp3.length - frame, name);
    assert.ok(Math.abs((mp3.readUInt32BE(index + 8) * 1152) / 32000 - seconds) < 0.1, name);
  }
});

test('night music responds to the study, pursuit, relief and the final escape', () => {
  const score = new Score();
  assert.equal(score.advance(0, { scene: 'race' }), 'highwall');
  assert.equal(score.advance(0, { scene: 'mats' }), 'chalk');
  assert.equal(score.advance(0, { scene: 'heist' }), 'ledger');
  assert.equal(score.advance(7, { scene: 'heist', room: 'office', study: false }), 'ledger');
  assert.equal(score.advance(0.35, { scene: 'heist', room: 'office' }), 'ledger');
  assert.equal(score.advance(0.35, { scene: 'heist', room: 'office' }), 'watch');
  assert.equal(score.advance(0.2, { scene: 'heist', tension: 0.72 }), 'postern');
  assert.equal(score.advance(8, { scene: 'heist' }), 'postern');
  assert.notEqual(score.advance(5, { scene: 'heist' }), 'postern');
  assert.equal(score.advance(0.2, { scene: 'escape', tension: 0 }), 'postern');
  assert.equal(score.advance(0.2, { scene: 'presentation' }), 'standards');
  assert.equal(score.advance(0.2, { scene: 'victory' }), 'departure');
});

test('long reconnaissance varies without switching at every doorway or angle', () => {
  const score = new Score();
  score.advance(0, { scene: 'heist' });
  assert.equal(score.advance(122, { scene: 'heist', first: true }), 'watch');
  assert.equal(score.advance(1, { scene: 'heist', first: false }), 'watch');
  assert.equal(score.advance(102, { scene: 'heist', first: true }), 'ledger');
});
