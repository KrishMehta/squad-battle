import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

import type { Preferences } from '../contracts';
import { maskHead } from '../eyes';
import type { Rider } from '../rider';
import type { Point } from '../sim/course';
import { head, type Player } from './motion';
import { lerp, limit, relative, trace, type Leaves } from './space';

interface Framing {
  close?: boolean;
  offering?: boolean;
  checking?: boolean;
  inspection?: number;
  atlas?: boolean;
}

export class Eyes {
  readonly camera = new PerspectiveCamera(69, 1, 0.035, 4000);
  private distance = 0;
  private offering = 0;
  private checking = 0;
  private tight = 0;
  private drawBack = 0;
  private sideways = 0;
  private reading = 0;
  private closer = 0;
  private first?: boolean;
  private readonly pos = new Vector3();
  private readonly end = new Vector3();
  private readonly direction = new Vector3();

  private readingPose(player: Player, frame: Framing, leaves: Leaves, dt: number) {
    const holding = frame.inspection !== undefined || frame.atlas;
    if (!holding && !this.drawBack && !this.sideways) return player;

    // A plan opens out to the left. Shift the shoulders away from a
    // bookshelf so both hands hold the margins clear of the print.
    const eye = head(player);
    let offset = 0;
    if (holding) {
      const inset = (side: number) => side * (1 - trace(eye, relative(eye, player.yaw, 0, side), leaves, 0.052));
      offset = -inset(frame.atlas ? -0.491 : -0.321) - inset(frame.atlas ? 0.163 : 0.284);
    }
    this.sideways += limit(offset - this.sideways, -dt / 0.46, dt / 0.46);
    const p = { ...player };
    if (this.sideways) {
      p.lean = limit(player.lean + this.sideways / 0.42, -1, 1);
      p.lean = lerp(player.lean, p.lean, trace(eye, head(p), leaves, 0.087));
    }

    // Reserve about 28 cm between the eye and the page. Move only the
    // upper body, leaving the patrols' view of the player unchanged.
    let space = 0;
    if (holding) {
      const from = relative(p, p.yaw, 0, p.lean * 0.42, eye.y - p.y);
      const reach = 0.412 + 0.193 * p.low;
      space = reach * (1 - trace(from, relative(from, p.yaw, reach), leaves, 0.075));
    }
    const back = Math.min(space, 0.155 + 0.177 * p.low);
    this.drawBack += limit(back - this.drawBack, -dt / 0.45, dt / 0.45);
    return p;
  }

  place(player: Player, prefs: Preferences, dt: number, leaves: Leaves, others: Point[],
    rider?: Rider, frame: Framing = {}) {
    const { close, offering = false, checking = false, inspection } = frame;
    const { camera, pos, end, direction } = this;
    const instant = prefs.reduced || prefs.first !== this.first;
    const p = this.readingPose(player, frame, leaves, instant ? 1 : dt);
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
    // Start and finish each move at rest. Changing views cuts directly to
    // the selected framing without moving the camera through the rider.
    const move = (from: number, to: number, seconds: number) =>
      instant ? to : from + limit(to - from, -dt / seconds, dt / seconds);
    this.tight = move(this.tight, close ? 1 : 0, 0.32);
    this.reading = move(this.reading, inspection === undefined ? 0 : 1, 0.42);
    if (inspection !== undefined || !this.reading) this.closer = move(this.closer, inspection ?? 0, 0.32);
    if (this.drawBack) {
      const back = relative(pos, p.yaw, -this.drawBack);
      this.drawBack *= trace(pos, back, leaves, 0.062);
      pos.copy(relative(pos, p.yaw, -this.drawBack));
    }
    if (prefs.first) {
      const front = relative(pos, p.yaw, 0.092 + 0.103 * p.low + 0.177 * limit((-p.pitch - 0.72) / 0.72), 0.012 * movement * Math.sin(p.gait));
      camera.position.copy(pos).lerp(front, trace(pos, front, leaves, 0.074));
    } else {
      // Clip the entire shoulder offset against the same physical volumes
      // used by guards. Shrink immediately, ease back after clearing a jamb.
      const zoom = this.checking;
      const tight = MathUtils.smoothstep(this.tight, 0, 1);
      const normal = lerp(p.crouching ? 2.35 : 2.92, 1.69 - 0.63 * this.offering, tight);
      const shift = lerp(0.58, 0.46 + 0.49 * this.offering, tight);
      // Move in over the selected shoulder to keep the letter beyond
      // the braid. The closer view follows the page as the arms draw in.
      const read = MathUtils.smoothstep(this.reading, 0, 1);
      const nearer = MathUtils.smoothstep(this.closer, 0, 1);
      const inset = (0.83 - 0.408 * nearer) * (0.62 + 0.38 * prefs.distance);
      const d = lerp(prefs.distance * lerp(normal, 1.04, zoom), inset, read);
      const shoulder = prefs.shoulder * lerp(lerp(shift, 0.67, zoom), 0.873 - 0.189 * nearer, read);
      const lift = lerp(0.16 + 0.27 * this.offering + 0.096 * zoom, 0.277 - 0.058 * nearer, read);
      const offset = relative(pos, p.yaw, 0, shoulder, lift);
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
        const focus = lerp(lerp(6.1, 2.15, tight), 1.24, zoom);
        const page = 0.81 - 0.17 * nearer + 0.255 * prefs.shoulder;
        // Interpolate inverse distance to keep turns gradual at close range.
        direction.multiplyScalar(1 / lerp(1 / focus, 1 / page, read)).add(pos).sub(camera.position).normalize();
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
    return { stance: p, drawBack: this.drawBack };
  }
}
