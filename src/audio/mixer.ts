import { clamp, impulse, placement, rooms } from './acoustics';
import { clips } from './clips';
import { Variations, type Layer } from './cues';
import type { Library, Track } from './library';
import type { Room, SoundPoint, Volumes } from './types';

function gain(ctx: AudioContext, to: AudioNode, value = 0) {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}

export function ramp(param: AudioParam, target: number, now: number, tau = 0.035) {
  param.setTargetAtTime(target, now, tau);
}

interface LocalVoice {
  point: SoundPoint;
  side: number;
  range: number;
  blocked: number;
  level: number;
  gain: GainNode;
  pan: StereoPannerNode;
  air: BiquadFilterNode;
}

export interface Loop {
  name: Track;
  node: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode;
}

export class Mixer {
  readonly master: GainNode;
  readonly music: GainNode;
  readonly ambience: GainNode;
  readonly effects: GainNode;
  readonly air: GainNode;
  readonly voices = new Set<LocalVoice>();
  readonly samples = new Variations();
  private lastRoom?: Room;
  private impulses = new Map<Room, AudioBuffer>();
  private reflection?: { send: GainNode; wet: GainNode };
  private onsets = 0;

  constructor(readonly ctx: AudioContext, readonly library: Library) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 8;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.19;
    limiter.connect(ctx.destination);
    this.master = gain(ctx, limiter);
    this.music = gain(ctx, this.master);
    this.ambience = gain(ctx, this.master);
    this.effects = gain(ctx, this.master);
    this.air = gain(ctx, this.effects, 1);
    this.air.channelCountMode = 'explicit';
    this.air.channelCount = 2;
  }

  volumes(v: Volumes, silent: boolean) {
    const now = this.ctx.currentTime;
    ramp(this.master.gain, silent ? 0 : v.master ?? 1, now, 0.011);
    for (const name of ['music', 'effects', 'ambience'] as const) ramp(this[name].gain, v[name], now, 0.019);
  }

  room(name: Room) {
    if (this.lastRoom === name) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const previous = this.reflection;
    if (previous) {
      ramp(previous.send.gain, 0, now, 0.041);
      ramp(previous.wet.gain, 0, now, 0.14);
      setTimeout(() => {
        this.air.disconnect(previous.send);
        previous.wet.disconnect();
      }, 850);
    }
    this.lastRoom = name;
    let response = this.impulses.get(name);
    if (!response) {
      const left = impulse(name, ctx.sampleRate, false);
      response = ctx.createBuffer(2, left.length, ctx.sampleRate);
      response.copyToChannel(left, 0);
      response.copyToChannel(impulse(name, ctx.sampleRate, true), 1);
      this.impulses.set(name, response);
    }
    const reverb = ctx.createConvolver();
    reverb.normalize = false;
    reverb.buffer = response;
    const wet = gain(ctx, this.effects);
    reverb.connect(wet);
    const send = gain(ctx, reverb, 1);
    this.air.connect(send);
    ramp(wet.gain, rooms[name].wet, now, 0.065);
    this.reflection = { send, wet };
  }

  loop(name: Track, bus: GainNode, start = 0): Loop | undefined {
    const buffer = this.library.decoded.get(name);
    if (!buffer) return;
    const { ctx } = this;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = name !== 'departure';
    if (name === 'foley') {
      start = this.library.lead + clips.ember[0];
      node.loopStart = start;
      node.loopEnd = start + clips.ember[1];
    }
    const level = gain(ctx, bus);
    const pan = ctx.createStereoPanner();
    node.connect(pan).connect(level);
    node.start(ctx.currentTime, start);
    return { name, node, level, pan };
  }

  fade(loop?: Loop, tau = 0.24) {
    if (!loop) return;
    const now = this.ctx.currentTime;
    ramp(loop.level.gain, 0, now, tau);
    loop.node.stop(now + 7 * tau);
  }

  private locate(voice: LocalVoice, space: ReturnType<typeof placement>, fresh: boolean) {
    const apply = (param: AudioParam, value: number) => {
      if (fresh) param.value = value;
      else ramp(param, value, this.ctx.currentTime, 0.024);
    };
    apply(voice.pan.pan, space.pan);
    apply(voice.gain.gain, voice.level * space.gain);
    apply(voice.air.frequency, Math.min(space.cutoff, this.ctx.sampleRate * 0.45));
  }

  listen(camera: ArrayLike<number>) {
    for (const voice of this.voices) {
      const space = placement(camera, voice.point, voice.blocked, voice.range, voice.side);
      this.locate(voice, space, false);
    }
  }

  play(layer: Layer, camera: ArrayLike<number>, boost: number, position?: SoundPoint, blocked = 0,
    range = 4, dry = false) {
    const { ctx } = this;
    const buffer = this.library.decoded.get('foley');
    if (!buffer || boost <= 0 || this.onsets >= 64) return;
    const [sample, strength, speed = 1, delay = 0, side = 0] = layer;
    const space = position && placement(camera, position, blocked, range, side);
    if (space && space.gain < 0.008) return;
    const [offset, length] = clips[this.samples.sample(sample)];
    const level = strength * boost;
    const gainNode = gain(ctx, dry ? this.effects : this.air, level);
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    const rate = speed * (0.959 + Math.random() * 0.082);
    node.playbackRate.value = rate;
    let anchor: LocalVoice | undefined;
    let travel = 0;
    if (position && space) {
      const pan = ctx.createStereoPanner();
      const air = ctx.createBiquadFilter();
      air.Q.value = -2;
      const point = { x: position.x, y: position.y, z: position.z };
      anchor = { point, side, range, blocked, level, gain: gainNode, pan, air };
      this.locate(anchor, space, true);
      this.voices.add(anchor);
      travel = Math.min(space.distance / 343, 0.38);
      node.connect(air).connect(pan).connect(gainNode);
    } else if (side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(side, -1, 1);
      node.connect(pan).connect(gainNode);
    } else {
      node.connect(gainNode);
    }
    this.onsets++;
    node.onended = () => {
      this.onsets--;
      if (anchor) this.voices.delete(anchor);
    };
    const start = ctx.currentTime + delay + travel;
    node.start(start, this.library.lead + offset);
    node.stop(start + length / rate);
  }
}
