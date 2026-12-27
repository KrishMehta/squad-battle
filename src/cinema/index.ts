import { MathUtils, type Group } from 'three';

import type { Engine } from '../contracts';
import { bondFor } from '../drake/bonds';
import { maskHead } from '../eyes';
import { presets } from '../rider/pose';
import { Chase } from '../scene/chase';
import { landing } from '../scene/field';
import { plaza, type Exhibit, type Inspection } from '../scene/inspect';
import { clamp, ease } from '../sim/course';
import { flight } from '../sim/flight';
import { Field } from './field';
import { Lamps } from './lamps';
import { exhibit } from './portraits';
import { companionView, crossingView, departureEscort, departureView, escort, period, titleView } from './route';

export type { Exhibit } from '../scene/inspect';
export type Look = { x: number; y: number; z: number };
type Shot = 'title' | 'departure' | Inspection;
const initialLook = { x: 0, y: 0, z: 0 };

/** Reuse the stage and rigs. The cinematic lens never takes control of the
 * rider's camera, even while a different rider is being loaded. */
export class Cinema {
  private lens = new Chase();
  readonly camera = this.lens.camera;
  private lamps: Lamps;
  private field: Field;
  private shot?: Shot;
  private request = 0;
  private selecting = false;
  private clock = 0;
  private f = flight();
  private cast: number[] = [];
  private visible = new Map<Group, boolean>();

  constructor(private engine: Engine) {
    this.lamps = new Lamps(engine.stage);
    this.field = new Field(engine.stage);
  }

  title() {
    return this.enter('title', 0);
  }

  departure(rider = 0) {
    return this.enter('departure', rider);
  }

  inspect(rider: number, exhibit: Exhibit, close = false) {
    if (exhibit === 'companion' && !bondFor(rider)[1]) exhibit = 'dragon';
    return this.enter({ exhibit, close }, rider);
  }

  private async enter(shot: Shot, index: number) {
    const { flock, stage } = this.engine;
    const version = ++this.request;
    this.shot = undefined;
    const cast = typeof shot === 'string' ? [1, 2, 10, 3].filter(i => i !== index).slice(0, 3) : [];
    this.selecting = true;
    const selection = flock.select(index).finally(() => {
      if (version === this.request) this.selecting = false;
    });
    try {
      const [selected] = await Promise.all([selection, flock.prepare(cast)]);
      if (!selected || version !== this.request) return;
    } catch (error) {
      if (version === this.request) throw error;
      return;
    }
    this.hideCast();
    this.cast = cast;
    this.f = flight(index, { x: 90, y: 133, z: -134 }, Math.PI);
    this.shot = shot;
    this.clock = 0;
    for (const group of [stage.world.castle, stage.escarpment.root, stage.course.root, flock.root]) {
      if (!this.visible.has(group)) this.visible.set(group, group.visible);
      group.visible = true;
    }
    this.lamps.enable(typeof shot === 'string');
    if (shot === 'departure') this.field.place(flock.mount(cast[0])!);
    else this.field.hide();
    stage.darken(0);
    stage.portrait(-1);
    maskHead(flock.hero.rider!, false);
  }

  private frame(shift: number, fov: number, lift: number, uprightShift: number) {
    const cam = this.camera;
    if (cam.view?.enabled) cam.clearViewOffset();
    const portrait = MathUtils.smoothstep(1.29 - cam.aspect, 0, 0.7);
    cam.fov = fov + 24 * portrait;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -MathUtils.lerp(shift, uprightShift, portrait);
    cam.projectionMatrix.elements[9] = -lift * portrait;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
  }

  private valley(dt: number, t: number) {
    const { flock, prefs } = this.engine;
    const { camera, f } = this;
    const time = prefs.reduced ? 1.6 : t;
    const { x, y, z, yaw, pitch, shift, fov } = titleView(time);
    camera.position.set(x, y, z);
    camera.lookAt(x + Math.sin(yaw), y + Math.tan(pitch), z - Math.cos(yaw));
    const near = Math.min(time % period, period - time % period);
    const pass = ease((10 - near) / 4);
    this.frame(shift, fov, 0.29 + 0.25 * pass, shift * (0.39 + 0.39 * pass));
    Object.assign(f, crossingView(time));
    f.beat = 4.1 + t * 2 * Math.PI * 34 / period;
    f.power = 0.12 + 0.44 * ease(Math.cos(t * 0.55));
    flock.start(dt, f, t);
    flock.wingman(-1, dt, companionView(time), t, camera);
    this.cast.forEach((index, i) => flock.wingman(index, dt, escort(t, i), t, camera));
  }

  private summit(dt: number, t: number) {
    const { flock, prefs } = this.engine;
    const { camera, f } = this;
    const time = prefs.reduced ? 13 : t;
    const view = departureView(time);
    camera.position.set(landing.x + view.x, landing.y + view.y, landing.z + view.z);
    camera.lookAt(landing.x + view.tx, landing.y + view.ty, landing.z + view.tz);
    this.frame(view.shift, view.fov, 0.19 + 0.29 * ease((time - 6) / 4), 0.19 - 0.34 * ease((time - 2) / 6));
    const call = ease((t - 4.3) / 0.88) * (1 - ease((t - 5.47) / 1.27));
    Object.assign(f, landing, { yaw: Math.PI, power: 0.052 + 0.13 * call, beat: t * 1.68 });
    f.y += 3.38 * flock.hero.scale;
    flock.start(dt, f, t, {
      mount: 1, fly: 0, jaw: call, impact: 0.21 * call, watch: 0.22 * Math.cos(t * 0.63)
    });
    if (f.index === 0) {
      const little = flock.companion;
      const p = {
        x: landing.x - 4.6, y: landing.y + 1.23, z: landing.z + 5.4,
        yaw: Math.PI - 0.57, pitch: 0, roll: 0
      };
      little.root.visible = true;
      little.place(p);
      little.pose(dt, p, t, t * 4.6, 0.072, { mount: 1, fly: 0, impact: 0, watch: 0.41 * Math.sin(t) });
    }
    this.cast.forEach((index, i) => {
      if (!i) {
        this.field.pose(flock.mount(index)!, t, dt);
        return;
      }
      flock.wingman(index, dt, departureEscort(t, i), t, camera);
    });
  }

  render(dt: number, look: Look = initialLook) {
    const { shot, camera, f } = this;
    if (!shot) return;
    const { renderer, flock, stage, prefs, grade, air } = this.engine;
    const { width, height } = renderer.domElement;
    const aspect = width / Math.max(1, height);
    if (aspect !== camera.aspect) this.lens.resize(width, height);
    const t = this.clock;
    const body = typeof shot !== 'string' && (shot.exhibit === 'portrait' || shot.exhibit === 'rider');
    const morning = shot === 'departure' ? ease(((prefs.reduced ? 13 : t) - 2.4) / 10) : 0;
    const dusk = shot === 'title' ? 0.54 : shot === 'departure' ? 0.58 - 0.22 * morning : 0;
    stage.portrait(body ? f.index : -1, !body);
    stage.darken(dusk);
    if (dusk) {
      stage.sun.intensity = 4.7 + 0.26 * morning;
      stage.sun.color.setHex(0xffd8a3);
      stage.scene.environmentIntensity *= 1.32;
    }
    let focus = 0;
    if (shot === 'title') this.valley(dt, t);
    else if (shot === 'departure') this.summit(dt, t);
    else {
      flock.start(dt, f, t, undefined, body);
      focus = exhibit(shot, f, look, this.lens, flock, t, dt);
    }
    stage.update(dt, t, camera, body ? plaza : f, 1.33 + 0.39 * Math.sin(t * 0.65));
    stage.world.shade(f, stage.sun, false);
    air.draw(t, camera, prefs.quality, -1, false);
    grade.render(stage.scene, camera, prefs.quality, focus, dusk);
    this.clock += clamp(dt, 0, 0.2);
  }

  private hideCast() {
    for (const index of this.cast) this.engine.flock.mount(index)!.root.visible = false;
    this.cast = [];
  }

  leave() {
    const { stage, flock } = this.engine;
    this.request++;
    if (this.selecting) {
      // Selecting the mounted rider cancels an in-flight model load in
      // Flock without replacing the rig or requesting another asset.
      const current = presets.findIndex((_, i) => bondFor(i)[0] === flock.hero.spec);
      void flock.select(current);
      this.selecting = false;
    }
    this.shot = undefined;
    this.lamps.enable(false);
    this.field.hide();
    for (const [group, visible] of this.visible) group.visible = visible;
    this.visible.clear();
    stage.darken(0);
    stage.portrait(-1);
    const hero = flock.hero;
    if (hero.rider!.group.parent !== hero.tack!.seat) {
      hero.tack!.seat.add(hero.rider!.group);
      hero.tack!.update(0, 0, 0);
    }
    hero.root.visible = true;
    flock.companion.root.visible = false;
    this.hideCast();
  }

  dispose() {
    this.leave();
    this.lamps.dispose();
    this.field.dispose();
  }
}
