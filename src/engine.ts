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
    tutorials: true, simpleMats: true, nightLift: 0, device: touch ? 'touch' : 'keys'
  };
}

export function resize(engine: Engine, scale = 1) {
  const { renderer, lens, prefs } = engine;
  const w = innerWidth, h = innerHeight;
  const cap = [1240, 1640, 2100, 2880][prefs.quality];
  const ratio = Math.min(devicePixelRatio, cap / Math.max(w, h)) * scale;
  renderer.setDrawingBufferSize(w, h, ratio);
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
      createStage(renderer, q, n => load(0.6 + n * 0.24)), Flock.create()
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
  private target = 0;
  private pending?: number;

  constructor(private readonly engine: Engine, readonly cadence = new Cadence()) {}

  configure(quality: number, scale = 1) {
    const { stage, prefs } = this.engine;
    if (prefs.quality !== quality) {
      prefs.quality = quality;
      stage.setQuality(quality);
      setRiderTextureQuality(quality);
    }
    this.scale = scale;
    this.pending = undefined;
    this.count = this.seconds = 0;
    resize(this.engine, scale);
  }

  resize() {
    resize(this.engine, this.scale);
  }

  resetAdaptive() {
    this.pending = undefined;
    this.count = this.seconds = 0;
    if (this.scale === 1) return false;
    this.scale = 1;
    this.resize();
    return true;
  }

  beforeDraw() {
    // Resizing clears the canvas. Change it just before the next draw so
    // the browser can still present the frame that led to this decision.
    if (this.pending) this.configure(this.engine.prefs.quality, this.pending);
  }

  private checkGPU(started: number, ready: () => void, dt: number) {
    // Browsers can coalesce timers or defer the GPU reply. Keep a fifth
    // of the new interval free, even if the check ran late.
    const budget = 1000 / this.cadence.target;
    const submitted = performance.now();
    const deadline = started + Math.min(1.5 * budget, 0.8 * dt * 1000);
    const gl = this.engine.renderer.getContext();
    if (submitted - started >= budget || !('fenceSync' in gl)) return;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    const poll = (retry: boolean) => {
      const status = gl.clientWaitSync(fence, 0, 0);
      const now = performance.now();
      if (retry && status === gl.TIMEOUT_EXPIRED && now + 4 < deadline) {
        setTimeout(poll, 4, false);
        return;
      }
      gl.deleteSync(fence);
      if (now <= deadline && (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED)) ready();
    };
    setTimeout(poll, started + budget - submitted, true);
  }

  frame(dt: number, started?: number) {
    if (dt > 0.3 || dt < 0.003) return;
    const touch = this.engine.prefs.device === 'touch';
    const rate = this.cadence.frame(dt, touch || started === undefined ? undefined : ready => this.checkGPU(started, ready, dt));
    const target = touch ? 30 : rate;
    if (this.target !== target) {
      this.target = target;
      this.count = this.seconds = 0;
    }
    this.count++;
    this.seconds += dt;
    if (this.seconds < 2.4) return;
    const ratio = target * this.seconds / this.count;
    this.count = this.seconds = 0;
    if (performance.now() - this.last < 3000) return;
    const q = this.engine.prefs.quality;
    // A preset switch can recompile the entire scene. Vary pixel count
    // alone and keep the shaders prepared for the selected lighting.
    const minimum = q >= 2 ? 0.55 : 0.7;
    if (ratio > 1.25 && this.scale > minimum) this.pending = Math.max(minimum, this.scale - 0.15);
    else if (ratio < 1.04 && this.scale < 1) this.pending = Math.min(1, this.scale + 0.05);
    else return;
    this.last = performance.now();
  }
}
