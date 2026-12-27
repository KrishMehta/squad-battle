import type { Camera } from 'three';

import { clamp, downstroke, nightAir, patrol, roomFor, windAt } from './acoustics';
import { cues, steps } from './cues';
import { Library, type Bed, type Track } from './library';
import { Mixer, ramp, type Loop } from './mixer';
import { Score } from './score';
import type { Cue, PlayCue, SoundFrame, SoundPoint, Volumes } from './types';

export type { Cue, PlayCue, SoundFrame, SoundPoint, Volumes } from './types';

const startingLevels = { master: 0.88, music: 0.7, effects: 0.9, ambience: 0.74, muted: false };
const dry = new Set<Cue>(['click', 'back', 'alert', 'danger', 'fall', 'breath', 'checkpoint', 'loss']);
const distant = new Set<Cue>(['wing', 'call', 'horn', 'land', 'takeoff', 'gate', 'flag']);
const audience = [
  { x: 0, y: 1.6, z: 6.3 },
  { x: -9.55, y: 2.4, z: 1.8 },
  { x: 9.55, y: 2.4, z: -2.2 }
];
const cooldown: Partial<Record<Cue, number>> = {
  murmur: 3.9, gasp: 1.18, cheer: 2.5, crowd: 5.4, horn: 1.1, call: 1.8, bell: 0.79, alert: 1.2, danger: 1.6
};

type Pending = [name: Cue, at: SoundPoint | undefined, strength: number, obstruction: number, ms: number];
const vary = (amount: number) => 1 + amount * (2 * Math.random() - 1);

function atmosphere(frame: SoundFrame): Bed {
  switch (frame.scene) {
    case 'presentation':
    case 'mats': return 'stands';
    case 'race':
    case 'victory':
    case 'title': return 'ridge';
    default: return 'night';
  }
}

/** A trusted press unlocks audio. Sounds have no effect on the simulation. */
export class Sound {
  private levels = { ...startingLevels };
  private paused = false;
  private closed = false;
  private activated = false;
  private ctx?: AudioContext;
  private mixer?: Mixer;
  private library?: Library;
  private frame: SoundFrame = { scene: 'title' };
  private listener = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  private score = new Score();
  private queue: Pending[] = [];
  private latest = new Map<Cue, number>();
  private remote = new Map<Cue, number>();
  private foot = 1;
  private rustle = 2;
  private stand = 0;
  private music?: Loop;
  private bed?: Loop;
  private flame?: Loop;
  private checkAt = 0;
  private adjustAt = 0;
  private lastWing?: number;
  private heartbeat = 0.64;
  private inhale = 3;
  private tack = 1.3;
  private call = 11;
  private heldBreath = 0;
  private speechFocus = 0;
  private fall = 0;
  private body = 0;

  constructor(settings?: Partial<Volumes>) {
    if (settings) this.set(settings);
  }

  private get silent() {
    const v = this.levels;
    return this.closed || this.paused || v.muted || !(v.master && (v.effects || v.ambience || v.music));
  }

  unlock() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return;
    this.activated = true;
    if (this.silent) return;
    if (!this.ctx) {
      try {
        const ctx = new AudioContext({ latencyHint: 'interactive' });
        const library = new Library(ctx, this.ready);
        const mixer = new Mixer(ctx, library);
        this.ctx = ctx;
        this.library = library;
        this.mixer = mixer;
        document.addEventListener('visibilitychange', this.visibility);
        document.addEventListener('touchend', this.resume, { passive: true });
        this.volume();
      } catch {
        // Denied or unsupported audio must never prevent launch.
        return;
      }
    }
    this.resume();
  }

  private resume = () => {
    const ctx = this.ctx;
    if (ctx && !this.silent && !document.hidden && ctx.state !== 'running') void ctx.resume().catch(() => {});
  };

  private visibility = () => {
    if (document.hidden) {
      this.queue.length = 0;
      void this.ctx?.suspend().catch(() => {});
    } else this.resume();
  };

  set(patch: Partial<Volumes>) {
    for (const channel of ['music', 'effects', 'ambience', 'master'] as const) {
      const value = patch[channel];
      if (value !== undefined && Number.isFinite(value)) this.levels[channel] = clamp(value);
    }
    if (typeof patch.muted === 'boolean') this.levels.muted = patch.muted;
    if (this.activated && !this.ctx) this.unlock();
    else this.volume();
  }

  pause(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused && this.activated && !this.ctx) this.unlock();
    else this.volume();
  }

  private volume() {
    if (!this.mixer) return;
    this.mixer.volumes(this.levels, this.silent);
    if (this.silent || !this.levels.effects) this.mixer.speech(this.listener);
    if (this.silent) {
      this.queue.length = 0;
      // Ramp down first. Freezing the audio clock keeps the same bar on resume.
      setTimeout(() => {
        if (this.silent) void this.ctx?.suspend().catch(() => {});
      }, 110);
    } else {
      this.resume();
      this.request();
    }
  }

  private request() {
    if (!this.library || this.silent) return;
    const wanted: Track[] = [];
    if (this.levels.effects) {
      wanted.push('foley');
      const { scene } = this.frame;
      if (scene === 'briefing' || scene === 'heist' || scene === 'escape') wanted.push('voices');
    }
    if (this.levels.music) wanted.push(this.score.movement);
    if (this.levels.ambience) wanted.push(atmosphere(this.frame));
    this.library.request(wanted);
    this.layers();
    this.checkAt = performance.now() + 700;
  }

  private ready = (track: Track) => {
    if (this.silent) return;
    this.layers();
    if (track === 'foley') {
      for (const [name, at, strength, obstruction, time] of this.queue.splice(0)) {
        if (performance.now() - time < 540) this.cue(name, at, strength, obstruction);
      }
    }
  };

  private layers() {
    const mixer = this.mixer;
    if (!mixer) return;
    const { scene, light, tension = 0 } = this.frame;
    const movement = this.score.movement;
    if (this.music && (this.music.name !== movement || !this.levels.music)) {
      mixer.fade(this.music, movement === 'departure' ? 0.13 : 0.39);
      this.music = undefined;
    }
    if (!this.music && this.levels.music) {
      // The first big brass entrance falls at the summit push-off.
      const start = scene === 'race' ? 9.42 : scene === 'presentation' ? 26.4 : scene === 'loss' ? 53.6 :
        movement === 'postern' && tension > 0.6 ? 35.7 : 0;
      this.music = mixer.loop(movement, mixer.music, start);
    }
    const bed = atmosphere(this.frame);
    if (this.bed && (this.bed.name !== bed || !this.levels.ambience)) {
      mixer.fade(this.bed);
      this.bed = undefined;
    }
    if (!this.bed && this.levels.ambience) this.bed = mixer.loop(bed, mixer.ambience);
    if (this.flame && (!light || !this.levels.effects)) {
      mixer.fade(this.flame, 0.054);
      this.flame = undefined;
    }
    if (!this.flame && this.levels.effects && light) this.flame = mixer.loop('foley', mixer.effects);
    this.balance();
  }

  private balance() {
    const mixer = this.mixer;
    if (!mixer) return;
    const now = mixer.ctx.currentTime;
    const f = this.frame;
    const tension = clamp(f.tension ?? 0);
    const room = roomFor(f);
    const heist = f.scene === 'heist' || f.scene === 'escape';
    const listening = heist && this.heldBreath > 0;
    mixer.room(room);
    mixer.listen(this.listener);
    if (this.music) {
      // Make room for warnings and nearby boots. Leave the breath and contact
      // sounds audible even at the most exposed point of a fall.
      const hush = this.fall > 0 ? 0.12 : listening ? 0.16 : this.levels.effects && f.speech ? 0.39 : 1;
      const gain = f.scene === 'escape' ? 0.89 + 0.18 * tension :
        f.scene === 'heist' ? 0.81 - 0.16 * tension : f.scene === 'mats' ? 0.78 + 0.14 * tension :
        f.scene === 'loss' ? 0.57 : f.scene === 'race' ? 0.96 : 1;
      ramp(this.music.level.gain, gain * hush, now, hush < 1 || f.scene === 'victory' ? 0.085 : 0.32);
    }
    if (this.bed) {
      const { level, node, pan, name } = this.bed;
      if (name === 'ridge') {
        const wind = windAt(f);
        ramp(level.gain, wind.level + (this.fall > 0 ? 0.4 : 0), now, 0.19);
        ramp(node.playbackRate, wind.speed, now, 0.22);
        ramp(pan.pan, wind.pan, now, 0.12);
      } else if (name === 'stands') {
        ramp(level.gain, (f.scene === 'presentation' ? 0.18 : 0.35) + 0.31 * tension, now, 0.2);
      } else {
        const air = nightAir(this.listener, room, f.study);
        ramp(level.gain, air.level * (listening ? 0.54 : 1 - 0.34 * tension), now, 0.47);
        ramp(pan.pan, air.pan, now, 0.23);
      }
    }
    if (this.flame) {
      ramp(this.flame.level.gain, listening ? 0.031 : f.first ? 0.084 : 0.048, now, 0.18);
      ramp(this.flame.pan.pan, f.first ? -0.19 : -0.07, now);
      ramp(this.flame.node.playbackRate, 0.79 + 0.068 * Math.sin(now * 0.69), now, 0.26);
    }
    this.adjustAt = now + 1 / 34;
  }

  cue: PlayCue = (name, at, strength = 1, obstruction = 0) => {
    const mixer = this.mixer;
    if (this.silent || !mixer || document.hidden || strength <= 0) return;
    if (name === 'fall') this.fall = 3.7;
    if (name === 'catch') this.fall = 0;
    if (name === 'alert' || name === 'danger') this.heldBreath = 1.45;
    if (!this.levels.effects) return;
    if (!this.library?.decoded.has('foley')) {
      if (this.queue.length >= 12) this.queue.shift();
      const source = at && { x: at.x, y: at.y, z: at.z };
      this.queue.push([name, source, strength, obstruction, performance.now()]);
      return;
    }
    const now = mixer.ctx.currentTime;
    // A guard and the player may land on the same surface on the same tick.
    const recent = at ? this.remote : this.latest;
    const last = recent.get(name) ?? -Infinity;
    const stride = steps.has(name);
    if (now - last < (cooldown[name] ?? (at ? stride ? 0 : 0.014 : 0.044))) return;
    recent.set(name, now);
    let range = distant.has(name) ? 62 : name === 'murmur' ? 6.4 : stride ? 3.85 : 4.7;
    // Let a shouted warning cut through a running squad. Keep the
    // sentry’s heavy boots distinct, especially through a closed door.
    const fabric = name === 'leather' || name === 'armour';
    const duck = stride || fabric ? !at ? 0.68 : strength >= 0.72 ? 0.28 : 0.59 : 0;
    const boost = clamp(strength, 0, 2) * (1 - duck * this.speechFocus);
    if (!at && this.frame.scene === 'mats' && (name === 'cheer' || name === 'gasp' || name === 'crowd')) {
      // One knot of spectators reacts first. The opposing stand follows.
      const a = audience[this.stand];
      this.stand = (this.stand + 1) % audience.length;
      const b = audience[this.stand];
      for (const [sample, gain, rate = 1] of cues[name]) {
        mixer.play([sample, gain, rate], this.listener, boost, a, 0, 11);
        mixer.play([sample, gain * 0.66, rate * 0.92, 0.14], this.listener, boost, b, 0, 11);
      }
      return;
    }
    if (at && stride && this.frame.scene === 'heist') {
      const footfall = patrol(this.listener, at, this.frame, boost, obstruction);
      range = footfall.range;
      if (footfall.hush) this.heldBreath = Math.max(this.heldBreath, 0.97);
    }
    if (!at && stride && name !== 'mat') {
      // Keep the rider's own feet below the approaching patrol. Alternate
      // the heel and a slightly later scuff on the opposite sleeve.
      const { first, carrying } = this.frame;
      this.foot *= -1;
      const side = this.foot * (first ? 0.14 : 0.053);
      const [sample, level] = cues[name][0];
      mixer.play([sample, level * (first ? 0.56 : 0.46), 1, 0, side], this.listener, boost);
      mixer.play(['coat', first ? 0.19 : 0.11, 1.1, 0.057, -side], this.listener, boost);
      if (carrying && --this.rustle <= 0) {
        mixer.play(['rustle', first ? 0.14 : 0.093, 1.23, 0.091, side], this.listener, boost);
        this.rustle = 3 + Math.floor(Math.random() * 4);
      }
      return;
    }
    for (const layer of cues[name]) {
      mixer.play(layer, this.listener, boost, at, obstruction, range, dry.has(name));
    }
    if (stride && name !== 'mat') {
      mixer.play(['coat', 0.14, 1.1, 0.057], this.listener, boost, at, obstruction, range);
    }
  };

  private bodySounds(dt: number) {
    const { scene, effort = 0, first, speed = 0, beat, bank = 0, power = 0.7, tension = 0 } = this.frame;
    this.heldBreath = Math.max(0, this.heldBreath - dt);
    this.fall = Math.max(0, this.fall - dt);
    const aerial = scene === 'race';
    if (beat != null && this.lastWing != null && downstroke(this.lastWing, beat) &&
      this.ctx!.currentTime - (this.latest.get('takeoff') ?? -2) > 0.88) {
      this.cue('wing', undefined, 0.15 + 0.91 * clamp(power));
    }
    this.lastWing = beat;
    if (!this.levels.effects) return;
    const mix = this.mixer!;
    if (aerial && speed > 3 && (this.tack -= dt * (0.72 + 1.48 * Math.abs(bank))) <= 0) {
      mix.play(['tack', 0.18 + 0.15 * Math.abs(bank), 1, 0, clamp(bank, -0.53, 0.53)], this.listener, first ? 1.25 : 1);
      this.tack = 2.97 * vary(0.31);
    }
    if ((scene === 'title' || aerial || scene === 'victory') && (this.call -= dt) <= 0) {
      mix.play(['bellow', 0.22, 0.83, 0, Math.random() < 0.5 ? -0.69 : 0.69], this.listener, 0.82);
      this.call = (aerial ? 24 : 38) * vary(0.36);
    }
    if (!['heist', 'escape', 'mats', 'race'].includes(scene)) return;
    const burden = this.frame.carrying ? clamp(speed * 0.064, 0, 0.18) : 0;
    const strain = clamp(effort * 0.76 + tension * 0.56 + burden + (scene === 'escape' ? 0.16 : 0));
    this.body += (strain - this.body) * (1 - Math.exp(-dt / (strain > this.body ? 1.1 : 4.7)));
    const close = first ? 1 : 0.61;
    if ((this.inhale -= dt) <= 0 && this.heldBreath <= 0) {
      mix.play(['breathing', 0.047 + 0.22 * this.body, (scene === 'mats' ? 0.73 : 0.87) + 0.16 * this.body],
        this.listener, close, undefined, 0, 4, true);
      this.inhale = (5.6 - this.body * 4.24) * vary(0.14);
    }
    if ((this.body > 0.49 || this.fall) && (this.heartbeat -= dt) <= 0) {
      mix.play(['heart', this.fall ? 0.46 : 0.32 * this.body, 0.78 + this.body * 0.28],
        this.listener, close, undefined, 0, 4, true);
      this.heartbeat = 0.97 - 0.46 * this.body;
    }
  }

  update(dt: number, camera: Camera | undefined, frame: SoundFrame) {
    if (this.closed) return;
    const previous = this.frame;
    this.frame = { ...frame };
    if (camera) {
      camera.updateWorldMatrix(true, false);
      camera.matrixWorld.toArray(this.listener);
    }
    if (this.paused) return;
    const elapsed = clamp(dt, 0, 0.18);
    const before = this.score.movement;
    const score = this.score.advance(elapsed, frame);
    if (!this.ctx || this.silent || document.hidden) return;
    const changed = frame.scene !== previous.scene;
    if (changed) {
      this.lastWing = undefined;
      this.fall = this.heldBreath = 0;
      if (frame.scene !== 'escape') this.body = 0;
    }
    if (changed || score !== before || frame.light !== previous.light || performance.now() > this.checkAt) this.request();
    if (this.levels.effects) this.mixer!.speech(this.listener, frame.speech);
    const audible = !!frame.speech && !!this.library?.decoded.has('voices');
    this.speechFocus += (Number(audible) - this.speechFocus) * (1 - Math.exp(-elapsed * (audible ? 24 : 4)));
    this.bodySounds(elapsed);
    if (this.ctx.currentTime >= this.adjustAt || previous.first !== frame.first) this.balance();
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.library?.request([]);
    this.library = this.mixer = this.music = this.bed = this.flame = undefined;
    this.queue.length = 0;
    if (this.ctx) {
      document.removeEventListener('visibilitychange', this.visibility);
      document.removeEventListener('touchend', this.resume);
      void this.ctx.close().catch(() => {});
      this.ctx = undefined;
    }
  }
}
