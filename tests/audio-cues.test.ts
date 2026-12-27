import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { beds, clips, decoderLead } from '../src/audio/clips';
import { cues, Variations } from '../src/audio/cues';
import { articulation, seconds as voiceLength, voices, type Voice } from '../src/audio/voices';

test('the two mono banks and three stereo rooms have their expected sample counts', () => {
  for (const [name, seconds] of Object.entries({ ...beds, voices: voiceLength })) {
    const mp3 = readFileSync('src/audio/' + name + '.mp3');
    const frame = mp3.indexOf(Buffer.from([0xff, 0xfb]));
    const mono = mp3[frame + 3] >> 6 === 3;
    assert.equal(name === 'foley' || name === 'voices', mono);
    assert.equal((mp3[frame + 2] >> 2) & 3, 2);
    const index = frame + (mono ? 21 : 36);
    assert.match(mp3.toString('ascii', index, index + 4), /^(Xing|Info)$/);
    assert.equal(mp3.readUInt32BE(index + 12), mp3.length - frame, name);
    assert.ok(Math.abs(mp3.readUInt32BE(index + 8) * 1152 / 32000 - seconds) < 0.1, name);
  }
  let end = 0;
  for (const [name, [at, seconds]] of Object.entries(clips)) {
    assert.ok(at - end > 0.07 && seconds > 0, name);
    end = at + seconds;
  }
  assert.ok(end < beds.foley);
});

test('The watch recordings have safe gaps and speech envelopes that end with their lines', () => {
  let end = 0;
  for (const name of Object.keys(voices) as Voice[]) {
    const [start, length, levels] = voices[name];
    assert.ok(start - end >= 0.1 && length > 0.5, name);
    assert.equal(levels.length, Math.ceil(length * 25));
    assert.match(levels, /^[0-9a-z]*z[0-9a-z]*$/);
    assert.equal(articulation(name, -0.1), 0);
    assert.equal(articulation(name, length + 0.04), 0);
    end = start + length;
  }
  assert.ok(end < voiceLength);
});

test('WebKit encoder delay is measured on the first transient', () => {
  for (const rate of [24000, 32000, 48000]) {
    const pcm = new Float32Array(rate);
    assert.equal(decoderLead(pcm, rate), 0);
    pcm[Math.round(rate * (0.076719 + 0.026))] = -0.04;
    assert.ok(Math.abs(decoderLead(pcm, rate) - 0.026) <= 1 / rate);
  }
});

test('all cues resolve to real clips and consecutive footfalls vary', () => {
  const choose = new Variations();
  for (const layers of Object.values(cues)) {
    for (const [name, gain, speed = 1, delay = 0] of layers) {
      assert.ok(clips[choose.sample(name)]);
      assert.ok(gain > 0 && speed > 0 && delay >= 0);
    }
  }
  for (const group of ['boots', 'rugs', 'planks', 'turf', 'pebbles', 'nails', 'mats'] as const) {
    let last = choose.sample(group);
    for (let i = 0; i < 32; i++) {
      const sample = choose.sample(group);
      assert.notEqual(sample, last);
      last = sample;
    }
  }
});
