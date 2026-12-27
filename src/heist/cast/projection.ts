import * as T from 'three';

import { head } from '../motion';
import { floorY } from '../plan';
import { distance, heading, limit, openFloor, relative, trace } from '../space';
import type { Operation } from '../state';
import type { Name } from '../squad';
import type { Actor, View } from './actor';

const accent: Record<Name, number> = {
  Imogen: 0xd9acb8, Liam: 0xf6e5ba, Rhiannon: 0xe1cc94, Nadine: 0xebc68c, Quinn: 0xa7c8e5,
  Sawyer: 0xfbd49a, Ridoc: 0xadd5df, Emery: 0x9bd2bf, Heaton: 0xd5c492
};

function mote() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5);
      pixels[4 * (y * size + x) + 3] = 255 * Math.max(0, 1 - r * 2) ** 1.56;
    }
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A few dim points cling to the casting hand. They never travel from
 * the caster to a guard or reveal a hidden target through geometry. */
export class Signets {
  private readonly geometry = new T.BufferGeometry();
  private readonly color = new T.Color();
  private readonly positions = new T.BufferAttribute(new Float32Array(144 * 3), 3);
  private readonly colors = new T.BufferAttribute(new Float32Array(144 * 3), 3);
  private readonly glow = new T.PointsMaterial({
    map: mote(), size: 0.042, vertexColors: true, depthWrite: false, blending: T.AdditiveBlending,
    transparent: true, opacity: 0.88
  });
  private readonly points = new T.Points(this.geometry, this.glow);
  private count = 0;

  constructor(root: T.Group) {
    this.points.name = 'Signets';
    this.points.frustumCulled = false;
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('color', this.colors);
    root.add(this.points);
    this.clear();
  }

  clear() {
    this.count = 0;
    this.geometry.setDrawRange(0, 0);
    this.positions.needsUpdate = this.colors.needsUpdate = true;
  }

  hand(actor: Actor, name: Name, time: number) {
    if (actor.signal < 0.096 || !actor.group.visible) return;
    const p = actor.point('FingersR');
    const cold = name === 'Ridoc';
    for (let i = 0; i < 13; i++) {
      const a = time * (1.48 + i * 0.041) + 1.721 * i;
      const f = (time * (cold ? 1.3 : 0.82) + 0.531 * i) % 1;
      const radius = 0.033 + 0.051 * Math.sin(f * Math.PI);
      this.color.setHex(accent[name]).multiplyScalar(actor.signal * Math.sin(Math.PI * f) * 1.24);
      this.positions.setXYZ(this.count, p.x + Math.sin(a) * radius, p.y + (f - 0.41) * (cold ? -0.191 : 0.147),
        p.z + Math.cos(a) * radius);
      this.colors.setXYZ(this.count++, this.color.r, this.color.g, this.color.b);
    }
    this.geometry.setDrawRange(0, this.count);
  }

  dispose() {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.glow.map?.dispose();
    this.glow.dispose();
  }
}

export function projection(actor: Actor, s: Operation, view: View, dt: number) {
  const q = s.decoy;
  if (!q) {
    actor.hide();
    return;
  }
  const guard = s.guards.find(g => g.name === q.guard);
  const target = guard ? { x: guard.x, y: guard.y + 1.64, z: guard.z } : head(s.player);
  const yaw = heading(q, target);
  const age = 15 - q.life;
  const stride = Math.sin(age * 1.39);
  const step = relative(q, yaw, 0.118 * Math.sin(age * 2.78), 0.34 * stride);
  const clear = openFloor(step.x, step.z, s.leaves, 0.291) &&
    trace({ ...q, y: q.y + 1.04 }, { ...step, y: q.y + 1.04 }, s.leaves) > 0.994;
  const position = clear ? step : q;
  const lift = 0.026 + 0.018 * Math.sin(view.now * 4.26);
  const time = actor.place(view, { ...position, y: floorY(position.x, position.z) + lift }, yaw, dt);
  if (time < 0) return;
  const pose = { state: 'move' as const, phase: age * 4.87, speed: clear ? 0.64 : 0, wind: 0.54 };
  const reach = distance(position, target) < 3 ? 0.37 : 0.261;
  const fade = limit(Math.min(age, q.life) / 0.47);
  actor.hand(pose, 1, reach, 1.693 + 0.111 * Math.sin(5.2 * age), -0.283, fade,
    [0.31 * Math.cos(age * 7.8), 1, 0.14], [0, 0, -1], 0.2);
  actor.pose(time, pose, target, true, 0.24);
}
