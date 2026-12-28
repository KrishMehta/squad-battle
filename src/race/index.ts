import { artBuffer } from '../art';
import type { Activity, Engine, Input, Setup } from '../contracts';
import { maskHead } from '../eyes';
import { clamp, ease } from '../sim/course';
import { distance } from '../sim/land';
import { asset } from '../world/atmosphere';
import { SkyCamera } from './camera';
import { raceHud } from './hud';
import { buildPasses } from './passes';
import { Race, takeoff } from './race';
import { diving, Riding } from './riding';
import { Standards } from './standards';
import { RaceTerrain } from './terrain';
import { buildWatch } from './watch';

// The launch camera turns past the climbing face and the far ridges.
// Upload their maps while the riders load, before the camera moves.
function prepareTakeoff({ stage, renderer }: Engine) {
  for (const name of ['bark', 'fault', 'grit'] as const) {
    const { map, normalMap } = stage.kit.mat[name];
    if (map) renderer.initTexture(map);
    if (normalMap) renderer.initTexture(normalMap);
  }
  for (const ridge of stage.world.ridges) renderer.initTexture(ridge.material.uniforms.radiance.value);
}

export async function createRace(engine: Engine, setup: Setup): Promise<Activity> {
  const { stage, grade, flock, lens, air, prefs } = engine;
  const { camera } = lens;
  const data = await artBuffer(asset('relief.bin'));
  const land = new RaceTerrain(engine.land, new Int16Array(data));
  const run = new Race(land, setup, (...args) => engine.cue(...args), announce => engine.checkpoint(announce));
  const { s, heat } = run;
  const riders = Promise.all([flock.select(setup.rider), flock.prepare(heat.positions.map(p => p.model))]);
  if (run.launching) prepareTakeoff(engine);
  await riders;
  const passes = buildPasses(stage, land);
  const watch = buildWatch(stage.scene, stage.kit, land);
  const standards = new Standards(stage.scene, stage.kit, land);
  const rider = new Riding(flock.hero, stage.kit);
  const sky = new SkyCamera(camera, land);
  const { near, far } = camera;
  stage.world.castle.visible = stage.escarpment.root.visible = flock.root.visible = true;
  stage.darken(0);
  maskHead(flock.hero.rider!, false);

  function render(dt: number) {
    const { f } = s, t = s.intro + s.time;
    const { dragon, dive } = diving(s);
    if (run.launching) {
      const m = clamp((t - 0.38) / 3.8);
      const flying = t - 5.6;
      const airborne = flying >= 0;
      if (airborne) lens.flyby(f, t, prefs.reduced);
      else lens.mount(f, t, flock.hero.scale, prefs.reduced);
      flock.start(dt, f, t, {
        mount: m, fly: ease((t - 4.27) / 1.33),
        impact: 0.88 * ease(m / 0.12) * (1 - ease((m - 0.55) / 0.38)),
        reach: 1 - ease((t - 5.14) / 0.88)
      }, airborne);
      // Settle onto the racing grips during the wide flyby. Only the
      // camera changes when the player takes control at the horn.
      if (airborne) rider.place(s, dive, dt, false, flying / 1.16);
    } else {
      flock.start(dt, dragon, t, dive ? {
        mount: 1, fly: 1, impact: dive.impact * 0.34, jaw: dive.away * 0.45
      } : undefined, true);
      rider.place(s, dive, dt, prefs.first);
      sky.frame(dt, s, rider, dragon, dive, prefs);
    }
    // Interpolate the flying heat at display time. Wake strength stays
    // on the deterministic flight ticks, independent of render cadence.
    heat.locate(t - takeoff, f, land);
    for (const p of heat.positions) {
      if (!p.active || distance(f, p) > (prefs.quality === 0 ? 365 : 610)) continue;
      const mount = flock.mount(p.model)!;
      mount.root.visible = true;
      mount.fly(dt, p, t, camera, p.phase, p.power);
    }
    stage.portrait(-1, run.launching);
    stage.course.root.visible = Math.hypot(f.x, f.z + 28) < 420;
    stage.update(dt, t, camera, dragon, 1.18 + s.gust * 0.36);
    stage.world.shade(dragon, stage.sun, !run.launching);
    passes.draw(air, camera, prefs.quality, t);
    watch.draw(t, camera, air, prefs.quality);
    standards.draw(s, camera, stage.sun, air);
    air.draw(t, camera, prefs.quality, run.launching ? t - 5.21 : -1, false);
    grade.render(stage.scene, camera, prefs.quality);
  }

  return {
    scene: stage.scene, camera,
    step(dt: number, input: Input) {
      sky.step(dt, input, prefs);
      run.step(input, prefs.invert, dt);
    },
    render,
    hud: () => raceHud(run, prefs),
    audio() {
      const { f } = s;
      return {
        scene: 'race', room: 'open', first: prefs.first, tension: 1 - s.grip,
        effort: 1 - f.effort, speed: f.speed, beat: s.intro > 5 ? f.beat : undefined,
        bank: f.roll, power: f.power
      };
    },
    save: () => structuredClone(s),
    get result() { return run.result; },
    dispose() {
      passes.dispose();
      watch.dispose();
      standards.dispose();
      rider.dispose();
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
      stage.course.root.visible = true;
    }
  };
}
