import { PerspectiveCamera, Vector3 } from 'three';

import type { Input, Preferences } from '../contracts';
import { maskHead } from '../eyes';
import { grappling } from './animation';
import { clamp, damp, face, mix, range, smooth, wrap, type Match } from './match';
import type { Rig } from './rig';

const eye = new Vector3(), aim = new Vector3(), rival = new Vector3();

/** Both views stay live while the other one is selected. A cut never
 * interpolates through the rider or rewrites stance, timing or the target. */
export class MatCamera {
  readonly camera = new PerspectiveCamera(54, 1, 0.02, 76);
  private azimuth = 0;
  private pitch = 0;
  private still = 0;
  private heading = 0;
  private look = 0;
  private dip = 0;
  private angle = 0;
  private length = 0;
  private lift = 0;
  private previous = -1;

  get lookDown() { return smooth((-this.pitch - 0.45) / 0.82); }

  step(dt: number, input: Input, prefs: Preferences) {
    if (input.lookX || input.lookY) {
      this.still = 0;
      this.azimuth = wrap(this.azimuth + input.lookX);
      this.pitch = clamp(this.pitch + input.lookY, -1.41, 1.28);
    } else this.still += dt;
    if (input.pressed.has('centre')) this.azimuth = this.pitch = 0;
    else if (prefs.recenter && this.still > 1.21) {
      this.azimuth = damp(this.azimuth, 0, 4.8, dt);
      this.pitch = damp(this.pitch, 0, 4.8, dt);
    }
  }

  frame(s: Match, rigs: [Rig, Rig], dt: number, prefs: Preferences, aspect: number) {
    const cam = this.camera;
    cam.aspect = aspect;
    const [p, a] = s.players;
    const snap = s.bout !== this.previous;
    this.previous = s.bout;
    if (snap) this.azimuth = this.pitch = 0;
    const { tie, down } = grappling(s);
    const gap = range(p, a);
    const heading = face(p, a);
    const motion = prefs.reduced ? 0 : 1;
    const shake = p.impact * motion * prefs.shake;
    const compact = clamp(1.53 / aspect, 1, 1.46);
    const near = 1 - smooth((gap - 0.68) / 1.76);
    const celebrating = s.phase === 'award' ? smooth(s.age / 1.23) : 0;
    const bob = Math.sin(p.gait * Math.PI * 2) * Math.min(1, Math.hypot(p.vx, p.vz)) * prefs.bob * motion;
    const jitter = shake * 0.008 * Math.sin(s.elapsed * 67);

    // Anchor the eye at the centre of the two corneas. Smooth the aim
    // separately from displacement so a thrown shoulder cannot turn it.
    rigs[0].eye(eye);
    rigs[1].eye(rival);
    const away = Math.hypot(eye.x - rival.x, eye.z - rival.z);
    const eyeYaw = Math.atan2(rival.x - eye.x, eye.z - rival.z);
    const narrow = clamp((1.26 - aspect) / 0.69);
    const glance = heading + clamp(wrap(eyeYaw - heading), -0.47, 0.47) * (0.73 + 0.27 * narrow);
    const baseline = Math.atan2(rival.y - eye.y - 0.363 + 0.208 * near, Math.max(0.59, away));
    const resting = clamp(baseline, -0.354, 0.19) - 0.083 - 0.02 * tie;
    const tilt = mix(resting, s.hold.attacker === 0 ? -0.67 : 0.39, down);
    const turn = wrap(glance - this.look) * (1 - Math.exp(-dt * (19 + narrow * 17)));
    const cap = dt * (prefs.reduced ? 3.55 : 4.41 + 1.08 * narrow);
    this.look = snap ? glance : this.look + clamp(turn, -cap, cap);
    this.dip = snap ? tilt : damp(this.dip, tilt, 12.5, dt);

    // A close grapple is seen more from the side. The camera rises over
    // the front row and retracts before reaching the timber stands.
    this.heading = snap ? heading : this.heading + wrap(heading - this.heading) * (1 - Math.exp(-dt * 8.9));
    const side = prefs.shoulder * (0.793 + near * 0.17 + 0.22 * tie + 0.24 * down + 0.842 * celebrating);
    this.angle = snap ? side : damp(this.angle, side, 8.1, dt);
    const horizontal = this.heading - this.angle + this.azimuth;
    const distance = Math.max(2.33 + 0.41 * gap, (2.57 + gap * 0.38 - down * 0.41) * prefs.distance * compact) - 0.531 * celebrating;
    this.length = snap ? distance : damp(this.length, distance, 8.5, dt);
    const lift = clamp(0.227 + 0.19 * tie + 0.24 * down - 0.11 * celebrating - this.pitch, -0.106, 1.18);
    this.lift = snap ? lift : damp(this.lift, lift, 9.5, dt);

    maskHead(rigs[0].rider, prefs.first);
    if (prefs.first) {
      const yaw = this.look + this.azimuth;
      const pitch = clamp(this.dip + this.pitch + jitter + 0.003 * bob, -1.524, 1.52);
      cam.position.copy(eye);
      cam.position.y += 0.005 * bob;
      cam.rotation.set(pitch, -yaw, jitter * 0.459, 'YXZ');
      cam.near = 0.023;
      cam.fov = Math.min(102, prefs.fov + (compact - 1) * 31 + 5.5 * tie);
    } else {
      const lead = mix(0.5, s.leader === 0 ? 0.191 : 0.809, celebrating);
      aim.set(mix(p.x, a.x, lead), 0.964 - 0.36 * down + 0.287 * celebrating, mix(p.z, a.z, lead));
      const reach = this.length * Math.cos(this.lift);
      const height = Math.max(0.39, aim.y + this.length * Math.sin(this.lift));
      eye.set(aim.x - Math.sin(horizontal) * reach, height, aim.z + Math.cos(horizontal) * reach);
      const radial = Math.hypot(eye.x, eye.z);
      if (radial > 4.62) {
        const clear = smooth((radial - 4.62) / 1.36);
        eye.y = Math.max(eye.y, mix(height, 3.36, clear));
        if (radial > 6.97) {
          eye.x *= 6.97 / radial;
          eye.z *= 6.97 / radial;
        }
      }
      cam.position.copy(eye);
      aim.y += jitter * 0.82;
      cam.lookAt(aim);
      cam.near = 0.075;
      cam.fov = 53 + (compact - 1) * 29 - 1.8 * celebrating;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
