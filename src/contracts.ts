import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Stage } from './scene/stage';
import type { Grade } from './scene/grade';
import type { Chase } from './scene/chase';
import type { Flock } from './scene/flock';
import type { Air } from './scene/air';
import type { Ground } from './sim/land';
import type { Point } from './sim/course';
import type { Cue, SoundFrame } from './audio/types';

export type Leg = 'race' | 'mats' | 'heist';
export type Mode = 'story' | 'practice' | 'challenge' | 'trial';
export type Device = 'keys' | 'pad' | 'touch';
export type Difficulty = 'guided' | 'standard' | 'expert';
export type Setup = { mode: Mode; rider: number; seed: number; difficulty: Difficulty; restored?: unknown };
export interface Preferences {
  first: boolean;
  fov: number; // vertical degrees, default 69
  reduced: boolean;
  bob: number; // motion settings 0..1
  shake: number;
  blur: number;
  horizon: number;
  distance: number; // chase distance multiplier 0.7..1.5
  shoulder: number; // 1 right, -1 left
  recenter: boolean;
  invert: boolean; // main already inverts lookY, race handles lift
  quality: number; // 0..3
  nightLift: number; // 0..1, display only
  immersive: boolean;
  tutorials: boolean;
  simpleMats: boolean;
  device: Device;
}
export interface Engine {
  renderer: WebGLRenderer;
  stage: Stage;
  grade: Grade;
  lens: Chase;
  flock: Flock;
  air: Air;
  land: Ground;
  prefs: Preferences; // live
  cue(name: Cue, at?: Point, strength?: number, occlusion?: number): void;
  checkpoint(announce?: boolean): void; // main snapshots after the current step
}
export type Action = 'surge' | 'brake' | 'follow' | 'brace' | 'strike' | 'heavy' | 'guard' | 'evade' | 'grapple'
  | 'run' | 'crouch' | 'use' | 'peek' | 'left' | 'right' | 'light' | 'throw' | 'signal' | 'plan' | 'focus'
  | 'centre' | 'confirm' | 'skip' | 'back';
export interface Input {
  x: number; // right positive [-1,1]
  y: number; // forward positive [-1,1], W dives
  lookX: number; // radians this step, right positive
  lookY: number; // up positive
  held: Set<Action>;
  pressed: Set<Action>;
}
export function idleInput(): Input {
  return { x: 0, y: 0, lookX: 0, lookY: 0, held: new Set(), pressed: new Set() };
}

export interface Meter { label: string; value: number; tone?: 'gold' | 'red' | 'blue' | 'green' }
export interface Hud {
  title: string; // concise phase/area
  objective: string;
  stat?: string; // top right, e.g. time or standing
  detail?: string; // below stat
  meters?: Meter[]; // 0..1
  prompt?: string; // use {strike} etc for automatic input labels
  timing?: { action: 'strike' | 'guard'; value: number };
  hint?: string;
  speech?: string;
  speaker?: string;
  danger?: number;
  marker?: Point & { label: string }; // projected with edge direction
  reticle?: boolean;
}
export interface Outcome {
  won: boolean;
  title: string;
  description: string;
  seconds: number;
  rank?: number;
  stats?: [string, string][];
}
export interface Activity {
  scene: Scene;
  camera: PerspectiveCamera;
  step(dt: number, input: Input): void; // 1/120 s
  render(dt: number): void; // renders through grade or renderer, handle aspect via renderer.domElement
  hud(): Hud;
  audio(): SoundFrame;
  save(): unknown; // JSON serialisable
  refreshQuality?(previous: number, progress: (p: number) => void): Promise<Activity>;
  result?: Outcome;
  dispose(): void;
  bout?: number; // mats, zero-based
  setSparring?(simple: boolean): void;
}
