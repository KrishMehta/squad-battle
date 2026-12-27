import { Scene } from 'three';

import { trackArt } from './art';
import { Cadence } from './cadence';
import type { Engine, Preferences } from './contracts';
import { setRiderTextureQuality } from './rider';
import { Air } from './scene/air';
import { Chase } from './scene/chase';
import { Flock } from './scene/flock';
import { Grade } from './scene/grade';
import { mountain } from './scene/mountains';
import { createStage, rendererFor } from './scene/stage';

export function preferences(): Preferences {
  const touch = matchMedia('(pointer: coarse)').matches;
  return {
    first: false, fov: 69, reduced: matchMedia('(prefers-reduced-motion)').matches,
    bob: 0.45, shake: 0.35, blur: 0, horizon: 0.84, distance: 1, shoulder: 1,
    recenter: true, invert: false, quality: touch ? 0 : 2, immersive: false,
    tutorials: true, nightLift: 0, device: touch ? 'touch' : 'keys'
  };
}

export function resize(engine: Engine, scale = 1) {
  const { renderer, lens, prefs } = engine;
  const w = innerWidth, h = innerHeight;
  const cap = [1240, 1640, 2100, 2880][prefs.quality];
  renderer.setPixelRatio(Math.min(devicePixelRatio, cap / Math.max(w, h)) * scale);
  renderer.setSize(w, h, false);
  lens.resize(w, h);
}

export async function createEngine(canvas: HTMLCanvasElement, prefs = preferences(), progress = (_n: number) => {}): Promise<Engine> {
  const q = prefs.quality;
  setRiderTextureQuality(q);
  const renderer = rendererFor(canvas, q);
  let peak = 0;
  const load = (n: number) => progress(peak = Math.max(peak, n));
  trackArt(n => load(n * 0.62));
  try {
    const [stage, flock] = await Promise.all([
      createStage(renderer, q, n => load(0.6 + n * 0.24)), Flock.create(new Scene())
    ]);
    stage.scene.add(flock.root);
    load(0.89);
    const land = mountain(stage);
    const air = new Air(stage.scene, stage.world.flow, stage.course.braziers);
    const engine = { renderer, stage, flock, land, air, lens: new Chase(), grade: new Grade(renderer),
      prefs, cue() {}, checkpoint() {} };
    resize(engine);
    load(0.96);
    return engine;
  } catch (error) {
    renderer.dispose();
    throw error;
  } finally {
    trackArt();
  }
}

export class Resolution {
  private scale = 1;
  private seconds = 0;
  private count = 0;
  private last = -1;

  constructor(private readonly engine: Engine, readonly cadence = new Cadence()) {}

  configure(quality: number, scale = 1) {
    const { stage, prefs } = this.engine;
    if (prefs.quality !== quality) {
      prefs.quality = quality;
      stage.setQuality(quality);
      setRiderTextureQuality(quality);
    }
    this.scale = scale;
    this.count = this.seconds = 0;
    resize(this.engine, scale);
  }

  resize() {
    resize(this.engine, this.scale);
  }

  frame(dt: number) {
    if (dt > 0.3 || dt < 0.003) return;
    const target = this.cadence.frame(dt);
    this.count++;
    this.seconds += dt;
    if (this.seconds < 2.4) return;
    const touch = this.engine.prefs.device === 'touch';
    const ratio = (touch ? 30 : target) * this.seconds / this.count;
    this.count = this.seconds = 0;
    if (performance.now() - this.last < 3000) return;
    const q = this.engine.prefs.quality;
    if (ratio > 1.25 && this.scale > 0.71) this.configure(q, Math.max(0.7, this.scale - 0.15));
    else if (ratio > 1.25 && q > 0) this.configure(q - 1, 0.9);
    else if (ratio < 1.04 && this.scale < 1) this.configure(q, Math.min(1, this.scale + 0.05));
    else return;
    this.last = performance.now();
  }
}
