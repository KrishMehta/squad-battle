import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three';

import type { Activity, Engine, Setup } from '../contracts';
import { animate } from './animation';
import { fighter, type Cadet } from './cadet';
import { MatCamera } from './camera';
import { advanceMatch, pressure } from './combat';
import { fillGym } from './crowd';
import { buildGym } from './gym';
import { matHud, matResult } from './hud';
import { lightGym } from './lighting';
import { bouts, riderFor, setSparring, startMatch, type CueListener, type Match } from './match';
import type { Rig } from './rig';

export async function createMats(engine: Engine, setup: Setup): Promise<Activity> {
  return matView(engine, startMatch(setup, engine.prefs.simpleMats), new MatCamera());
}

async function matView(engine: Engine, s: Match, lens: MatCamera): Promise<Activity> {
  const { renderer, prefs, grade, stage } = engine;
  const scene = new Scene();
  const gym = buildGym(stage.kit, { night: false, quality: prefs.quality });
  const lights = lightGym(scene, engine);
  scene.add(gym.root);

  const heroes = new Map<number, Cadet>();
  const guests: Cadet[] = [];
  let crowd: Awaited<ReturnType<typeof fillGym>>;
  function dispose() {
    for (const cadet of [...heroes.values(), ...guests]) cadet?.dispose();
    crowd?.dispose();
    gym.dispose();
    lights.dispose();
    scene.clear();
  }

  const models = s.practice ? [s.chosen] : bouts.map(b => b.rider);
  const creating = [
    fillGym(scene, prefs.quality).then(value => crowd = value),
    ...models.map(async i => heroes.set(i, await fighter(scene, i))),
    ...bouts.map(async (b, i) => guests[i] = await fighter(scene, b.base, i))
  ];
  const rejected = (await Promise.allSettled(creating)).find(r => r.status === 'rejected');
  if (rejected) {
    dispose();
    throw rejected.reason;
  }

  // Upload each pair's skin, uniform and geometry before the clock starts.
  // A small offscreen pass also prepares the riders standing by the chalk.
  const cast = [...heroes.values(), ...guests];
  const target = new WebGLRenderTarget(8, 8);
  const previous = renderer.getRenderTarget();
  try {
    for (const actor of cast) actor.enter();
    const camera = new PerspectiveCamera(70, 1, 0.1, 24);
    camera.position.set(0, 1.1, 8);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    for (const actor of cast) actor.exit();
  } catch (err) {
    dispose();
    throw err;
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
  }

  let last = -1;
  let active: [Cadet, Cadet];
  let rigs: [Rig, Rig];
  function enter() {
    if (s.bout === last) return;
    if (active) for (const actor of active) actor.exit();
    active = [heroes.get(riderFor(s))!, guests[s.bout]];
    rigs = [active[0].rig, active[1].rig];
    for (const actor of active) actor.enter();
    last = s.bout;
  }
  enter();

  const cue: CueListener = (name, side, intensity) => {
    const rival = s.players[1];
    engine.cue(name, side === 1 ? { x: rival.x, y: 1.1, z: rival.z } : undefined, intensity);
  };

  return {
    scene, camera: lens.camera,
    get bout() { return s.bout; },
    setSparring: simple => setSparring(s, simple),
    step(dt, input) {
      const count = s.checkpoints;
      lens.step(dt, input, prefs);
      advanceMatch(s, dt, input, cue);
      if (count !== s.checkpoints) engine.checkpoint();
    },
    render(dt) {
      enter();
      const { width, height } = renderer.domElement;
      gym.update(s.elapsed);
      lights.update(s.elapsed);
      animate(s, rigs, dt, prefs.first ? lens.lookDown : 0);
      for (const actor of active) actor.shadow();
      lens.frame(s, rigs, dt, prefs, width / Math.max(1, height));
      crowd.update(s, dt, prefs.quality, lens.camera);
      grade.render(scene, lens.camera, prefs.quality, 0, 1);
    },
    hud: () => matHud(s, prefs),
    audio() {
      const p = s.players[0];
      return {
        scene: 'mats', room: 'gym', first: prefs.first,
        tension: pressure(s), effort: 1 - p.stamina / 100, speed: Math.hypot(p.vx, p.vz)
      };
    },
    save: () => structuredClone(s),
    async refreshQuality(previous) {
      if ((previous === 0) === (prefs.quality === 0)) return this;
      dispose();
      return matView(engine, s, lens);
    },
    get result() { return s.phase === 'done' ? matResult(s) : undefined; },
    dispose
  };
}
