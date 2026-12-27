import { Vector3, type PerspectiveCamera } from 'three';

import type { Input, Preferences } from '../contracts';
import { clamp, damp, ease, mix, wrap } from '../sim/course';
import type { Flight } from '../sim/flight';
import { bridgeHit, type RaceTerrain } from './terrain';
import type { Riding } from './riding';
import type { RaceState } from './race';
import type { motion } from './recovery';

const eye = new Vector3(), target = new Vector3(), origin = new Vector3();
const ray = new Vector3(), ahead = new Vector3();

function clear(land: RaceTerrain, a: Vector3, b: Vector3) {
  const d = a.distanceTo(b);
  const n = Math.ceil(d / 1.6);
  for (let i = 1; i <= n; i++) {
    ray.lerpVectors(a, b, i / n);
    const { x, y, z } = ray;
    if (y < land.top(x, z, 1) + 1.35 || bridgeHit(x, y, z, 1.2)) return Math.max(0, (i - 1.2) / n);
  }
  return 1;
}

function direction(out: Vector3, yaw: number, pitch: number) {
  const c = Math.cos(pitch);
  return out.set(Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
}

export class SkyCamera {
  private orbit = 0;
  private tilt = 0;
  private rest = 0;
  private heading = 0;
  private pitch = 0;
  private zoom = 1;
  private snap = true;

  constructor(private camera: PerspectiveCamera, private land: RaceTerrain) {}

  step(dt: number, input: Input, prefs: Preferences) {
    if (input.lookX || input.lookY) {
      this.rest = 0;
      this.orbit = wrap(this.orbit + input.lookX);
      this.tilt = clamp(this.tilt + input.lookY, -1.5, 1.55);
    } else this.rest += dt;
    if (input.pressed.has('centre')) {
      this.orbit = this.tilt = 0;
    } else if (prefs.recenter && this.rest > 1.15) {
      this.orbit = damp(this.orbit, 0, 4.1, dt);
      this.tilt = damp(this.tilt, 0, 4.1, dt);
    }
  }

  frame(dt: number, s: RaceState, rider: Riding, dragon: Flight, dive: ReturnType<typeof motion> | undefined,
    prefs: Preferences) {
    const { camera: cam, land } = this;
    const { f } = s;
    const speed = ease((f.speed - 20) / 34);
    const narrow = clamp(1.68 / cam.aspect, 1, 1.34);
    const yaw = f.yaw;
    const motion = prefs.reduced ? 0 : 1;
    if (this.snap) {
      this.heading = yaw;
      this.pitch = f.pitch;
    }
    this.heading += wrap(yaw - this.heading) * (1 - Math.exp(-dt * (prefs.reduced ? 18 : 10)));
    this.pitch = damp(this.pitch, f.pitch, 10, dt);
    this.snap = false;
    cam.far = 5700;
    if (cam.view?.enabled) cam.clearViewOffset();
    if (prefs.first) {
      rider.eye(eye, this.orbit, this.tilt);
      const bank = prefs.reduced ? 0 : -f.roll * mix(0.91, 0.028, prefs.horizon);
      const shake = motion * prefs.shake * (0.004 * s.strain + 0.021 * (dive?.impact ?? 0));
      const bob = motion * prefs.bob * Math.sin(f.beat - 0.52) * 0.017;
      const pitch = clamp(this.pitch - 0.18 + this.tilt - (dive?.away ?? 0) * 0.31 * motion +
        bob + Math.sin(s.time * 32) * shake, -1.54, 1.5);
      direction(ahead, yaw + this.orbit, pitch);
      cam.position.copy(eye).addScaledVector(ahead, 0.012);
      cam.lookAt(target.copy(eye).add(ahead));
      cam.rotateZ(bank);
      cam.near = 0.038;
      cam.fov = Math.min(101, prefs.fov + (narrow - 1) * 26 + 4 * speed * motion);
    } else {
      const angle = this.heading + this.orbit;
      const climb = ease((this.pitch - 0.08) / 0.43);
      // The clubbed tail drops towards the viewer during the upstroke
      // on steep climbs. Keep the ground in view as the nose rises.
      const lift = ease((this.pitch + 0.07) / 0.3);
      const pitch = clamp(this.pitch * (0.87 + climb * 0.14) + this.tilt - 0.227, -1.42, 1.28);
      direction(ahead, angle, pitch);
      const split = dive?.away ?? 0;
      target.copy(dragon).addScaledVector(ahead, 5.65 * narrow);
      target.y += 4.9 - 0.76 * climb - 0.61 * lift + split * 1.85;
      const lateral = prefs.shoulder * (0.82 + split * 5.68 * motion);
      target.x += Math.cos(angle) * lateral;
      target.z += Math.sin(angle) * lateral;
      const length = (38.1 + 3 * speed + 1.21 * lift) * prefs.distance * narrow;
      eye.copy(target).addScaledVector(ahead, -length);
      origin.copy(dragon);
      origin.y += 2.45;
      const safe = clear(land, origin, eye);
      this.zoom = Math.min(safe, damp(this.zoom, 1, 8, dt));
      eye.lerpVectors(origin, eye, this.zoom);
      cam.position.copy(eye);
      cam.lookAt(target);
      cam.rotateZ(-f.roll * 0.105 * motion);
      cam.near = 0.16;
      cam.fov = 54 + speed * 6 * motion;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
