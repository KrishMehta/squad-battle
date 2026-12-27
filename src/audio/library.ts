import { beds, decoderLead } from './clips';
import { movements } from './score';
import { seconds as voiceLength } from './voices';

import standards from './standards.mp3?url';
import highwall from './highwall.mp3?url';
import chalk from './chalk.mp3?url';
import ledger from './ledger.mp3?url';
import watch from './watch.mp3?url';
import postern from './postern.mp3?url';
import departure from './departure.mp3?url';
import foley from './foley.mp3?url';
import night from './night.mp3?url';
import ridge from './ridge.mp3?url';
import stands from './stands.mp3?url';
import voices from './voices.mp3?url';

const files = { standards, highwall, chalk, ledger, watch, postern, departure, foley, night, ridge, stands, voices };
const seconds = { ...movements, ...beds, voices: voiceLength };
export type Track = keyof typeof files;
export type Bed = Exclude<keyof typeof beds, 'foley'>;

/** The current cue bank, score and environment. A fading voice holds its
 * own reference, so its buffer can leave the cache as soon as we change rooms. */
export class Library {
  readonly decoded = new Map<Track, AudioBuffer>();
  lead = 0;
  private decoder: BaseAudioContext;
  private loading = new Map<Track, AbortController>();
  private retry = new Map<Track, number>();

  constructor(context: AudioContext, private ready: (track: Track) => void) {
    try {
      const compact = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4;
      this.decoder = new OfflineAudioContext(2, 1, compact ? 24000 : 32000);
    } catch {
      this.decoder = context;
    }
  }

  request(wanted: Track[]) {
    for (const name of this.decoded.keys()) {
      if (!wanted.includes(name)) this.decoded.delete(name);
    }
    for (const [name, transfer] of this.loading) {
      if (!wanted.includes(name)) {
        this.loading.delete(name);
        transfer.abort();
      }
    }
    for (const name of wanted) {
      if (this.decoded.has(name) || this.loading.has(name)) continue;
      const next = this.retry.get(name);
      if (!next || performance.now() >= next) void this.fetch(name, !!next);
    }
  }

  private async fetch(name: Track, retry: boolean) {
    const controller = new AbortController();
    this.loading.set(name, controller);
    const timer = setTimeout(() => controller.abort(), 24000);
    try {
      const response = await fetch(files[name], { signal: controller.signal, cache: retry ? 'reload' : 'default' });
      if (!response.ok) throw Error('Audio request interrupted');
      const buffer = await this.decoder.decodeAudioData(await response.arrayBuffer());
      // Decoders can accept half an MP3. Never loop a partial movement.
      if (Math.abs(buffer.duration - seconds[name]) > 0.13) throw Error('Incomplete audio');
      if (this.loading.get(name) !== controller) return;
      if (name === 'foley') this.lead = decoderLead(buffer.getChannelData(0), buffer.sampleRate);
      this.decoded.set(name, buffer);
      this.retry.delete(name);
      this.ready(name);
    } catch {
      if (this.loading.get(name) === controller) this.retry.set(name, performance.now() + (retry ? 15000 : 900));
    } finally {
      clearTimeout(timer);
      if (this.loading.get(name) === controller) this.loading.delete(name);
    }
  }
}
