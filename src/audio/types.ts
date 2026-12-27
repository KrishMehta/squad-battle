import type { Voice } from './voices';

export type Cue =
  | 'click' | 'back' | 'checkpoint' | 'victory' | 'loss'
  | 'mount' | 'takeoff' | 'wing' | 'call' | 'flag' | 'gate' | 'fall' | 'catch' | 'land' | 'horn' | 'strain'
  | 'punch' | 'hit' | 'block' | 'dodge' | 'grapple' | 'throw' | 'pin' | 'escape' | 'bell' | 'cheer' | 'gasp' | 'crowd'
  | 'stone' | 'wood' | 'metal' | 'gravel' | 'grass' | 'carpet' | 'mat' | 'leather' | 'armour' | 'breath'
  | 'murmur' | 'door' | 'close' | 'creak' | 'lock' | 'unlock' | 'drawer' | 'steam' | 'paper' | 'map' | 'stamp'
  | 'signal' | 'distract' | 'alert' | 'danger' | 'flame' | 'magic' | 'memory' | 'sight' | 'retrieve'
  | 'ice' | 'bend' | 'projection' | 'ward' | 'wind';

export interface SoundPoint {
  x: number;
  y: number;
  z: number;
}

export interface Volumes {
  music: number;
  effects: number;
  ambience: number;
  master?: number;
  muted?: boolean;
}

export type Room = 'open' | 'court' | 'hall' | 'corridor' | 'stairs' | 'office' | 'gym';
export type SoundScene = 'title' | 'race' | 'mats' | 'briefing' | 'heist' | 'escape' | 'presentation' | 'victory' | 'loss';

export interface Speech {
  voice: Voice;
  age: number;
  point: SoundPoint;
  blocked: number;
}

export interface SoundFrame {
  speech?: Speech;
  scene: SoundScene;
  room?: Room;
  first?: boolean;
  /** Alertness, crowd energy or risk of falling, from 0 to 1. */
  tension?: number;
  /** Physical exertion, from 0 (rest) to 1 (exhausted). */
  effort?: number;
  speed?: number; // m/s
  light?: boolean;
  /** A roll of parchment in the rider's arms. */
  carrying?: boolean;
  /** True inside the General's office. Other wood-lined rooms share its acoustics. */
  study?: boolean;
  /** Continuous wing phase in radians. Omit when grounded. */
  beat?: number;
  bank?: number; // radians
  power?: number; // wing stroke strength
}

export type PlayCue = (name: Cue, at?: SoundPoint, strength?: number, occlusion?: number) => void;
