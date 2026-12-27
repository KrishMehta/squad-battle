import { PerspectiveCamera, Vector3 } from 'three';

import type { Preferences } from '../contracts';
import { maskHead } from '../eyes';
import type { Rider } from '../rider';
import type { Point } from '../sim/course';
import { head, type Player } from './motion';
import { limit, relative, trace, type Leaves } from './space';

export class Eyes {
  readonly camera = new PerspectiveCamera(69, 1, 0.035, 4000);
  private distance = 0;
  private offering = 0;
  private checking = 0;
  private first?: boolean;
  private readonly pos = new Vector3();
  private readonly end = new Vector3();
  private readonly direction = new Vector3();

  place(p: Player, prefs: Preferences, dt: number, leaves: Leaves, others: Point[], close = false,
    rider?: Rider, offering = false, checking = false) {
    const { camera, pos, end, direction } = this;
    const eye = head(p);
    const stress = prefs.reduced ? 0 : prefs.shake * p.flash;
    const movement = Math.min(p.speed * 0.49, 1.5) * (prefs.reduced ? 0 : prefs.bob);
    const bob = -0.016 * Math.cos(p.gait * 2) * movement + 0.004 * Math.sin(p.breath) + 0.009 * stress;
    pos.copy(eye);
    pos.y += bob;
    const target = relative(pos, p.yaw, Math.cos(p.pitch), 0, Math.sin(p.pitch));
    direction.copy(target).sub(pos);
    let hide = prefs.first;
    this.offering += (Number(offering) - this.offering) * (prefs.reduced ? 1 : 1 - Math.exp(-dt * 6.8));
    // Ease towards the showing hand without taking over the look stick.
    const glance = checking && !prefs.reduced && p.speed < 2.3;
    this.checking += (Number(glance) - this.checking) * (1 - Math.exp(-dt * (glance ? 5.7 : 9)));
    if (this.checking < 0.001 && !glance) this.checking = 0;
    if (prefs.first) {
      const front = relative(pos, p.yaw, 0.092 + 0.103 * p.low + 0.177 * limit((-p.pitch - 0.72) / 0.72), 0.012 * movement * Math.sin(p.gait));
      camera.position.copy(pos).lerp(front, trace(pos, front, leaves, 0.074));
    } else {
      // Clip the entire shoulder offset against the same physical volumes
      // used by guards. Shrink immediately, ease back after clearing a jamb.
      const zoom = this.checking;
      const normal = close ? 1.69 - 0.63 * this.offering : p.crouching ? 2.35 : 2.92;
      const shift = close ? 0.46 + 0.49 * this.offering : 0.58;
      const d = prefs.distance * (normal + (1.04 - normal) * zoom);
      const shoulder = prefs.shoulder * (shift + (0.67 - shift) * zoom);
      const offset = relative(pos, p.yaw, 0, shoulder, 0.16 + 0.27 * this.offering + 0.096 * zoom);
      end.copy(offset).addScaledVector(direction, -d);
      end.y = Math.max(p.y + 0.35, end.y);
      const len = end.distanceTo(pos);
      let clear = trace(pos, end, leaves, 0.18);
      for (const other of others) {
        const dx = other.x - pos.x, dz = other.z - pos.z;
        const ex = end.x - pos.x, ez = end.z - pos.z;
        const t = limit((ex * dx + ez * dz) / (ex * ex + ez * ez + 0.001));
        const y = pos.y + (end.y - pos.y) * t - other.y;
        if (y > 0 && y < 1.96 && Math.hypot(dx - ex * t, dz - ez * t) < 0.42) {
          clear = Math.min(clear, Math.max(0, t - 0.38 / len));
        }
      }
      const available = Math.max(0, clear * len - 0.025);
      this.distance = this.first !== false || prefs.reduced ? available :
        Math.min(available, this.distance + (available - this.distance) * (1 - Math.exp(-dt * 9)));
      const f = this.distance / len;
      camera.position.copy(pos).lerp(end, f);
      hide = this.distance < 0.56;
      if (hide) camera.position.copy(pos);
      else {
        const focus = close ? 2.15 : 6.1;
        direction.multiplyScalar(focus + (1.24 - focus) * zoom).add(pos).sub(camera.position).normalize();
      }
    }
    this.first = prefs.first;
    if (rider) maskHead(rider, hide);
    const aspectBoost = Math.max(0, 1.44 - camera.aspect) * 14;
    camera.fov = limit((prefs.first ? prefs.fov : 55 + (prefs.fov - 69) * 0.44) + aspectBoost, 46, 94);
    camera.near = hide ? 0.032 : 0.07;
    camera.lookAt(end.copy(camera.position).add(direction));
    camera.rotateZ(-(prefs.reduced ? 0.018 : 0.083) * p.lean + 0.008 * stress);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
