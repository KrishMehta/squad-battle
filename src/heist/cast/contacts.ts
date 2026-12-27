import * as T from 'three';

import type { Point } from '../../sim/course';
import { chamber, floorY, surfaceAt, turnX, turnZ } from '../plan';

const capacity = 256;

export class Contacts {
  readonly mesh: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly density = new T.InstancedBufferAttribute(new Float32Array(capacity), 1);
  private readonly transform = new T.Object3D();
  private readonly sole = new T.Vector3();
  private readonly toes = new WeakMap<T.Group, T.Object3D[]>();
  private readonly near = new Map<T.Group, number>();

  constructor(root: T.Group) {
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute float density;
        varying vec2 st;
        varying float weight;
        void main() {
          st = uv - .5;
          weight = density;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 st;
        varying float weight;
        void main() {
          float edge = smoothstep(0.,.5,length(st));
          gl_FragColor = vec4(0.,0.,0.,weight * (1.-edge));
        }`
    });
    const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    plane.setAttribute('density', this.density.setUsage(T.DynamicDrawUsage));
    this.mesh = new T.InstancedMesh(plane, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.name = 'Foot contact';
    root.add(this.mesh);
    this.clear();
  }

  clear() {
    this.near.clear();
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.density.needsUpdate = true;
  }

  add(p: Point, size = 1, strength = 0.74) {
    this.patch(p, size * 0.92, size * 0.704, strength);
  }

  actor(group: T.Group, distance: number, size = 1) {
    const detail = 1 - T.MathUtils.smoothstep(distance, 5, 10);
    this.add(group.position, size, 0.74 - 0.38 * detail);
    if (detail) this.near.set(group, detail);
  }

  // Sample after posing. The toes of a crouched cadet stay planted
  // while the heel lifts, so each sole has two independent shadows.
  settle() {
    for (const [group, detail] of this.near) {
      let pair = this.toes.get(group);
      if (!pair) {
        pair = [group.getObjectByName('ToeL')!, group.getObjectByName('ToeR')!];
        this.toes.set(group, pair);
      }
      const scale = group.scale.y;
      for (const toe of pair) {
        toe.updateWorldMatrix(true, false);
        const boot = toe.parent!.matrixWorld;
        const yaw = Math.atan2(boot.elements[8], boot.elements[10]);
        this.sole.set(0, -0.086, 0).applyMatrix4(boot);
        this.patch(this.sole, 0.261 * scale, 0.331 * scale, 0.85 * detail, yaw);
        this.sole.set(0, -0.036, -0.042).applyMatrix4(toe.matrixWorld);
        this.patch(this.sole, 0.287 * scale, 0.338 * scale, 0.85 * detail, yaw);
      }
    }
  }

  private patch({ x, y, z }: Point, width: number, depth: number, strength: number, yaw?: number) {
    const room = chamber(x, z);
    if (!room) return;
    let floor = floorY(x, z, room);
    let margin = Infinity;
    if (room.room === 'stairs') {
      // The walkable ramp cuts through the individual treads in masonry.ts.
      // Keep only the sole patches here. Each shrinks to zero at a riser.
      if (yaw == null) return;
      const spiral = room.id === 'spiral';
      const count = spiral ? 42 : 36, rise = 6 / count;
      const step = (floor - room.base) / rise;
      if (step > 0 && step < count) {
        const i = Math.floor(step);
        const length = spiral ? Math.hypot(x - turnX, z - turnZ) * Math.PI / count : 0.5;
        margin = Math.min(step - i, i + 1 - step) * length;
        floor = room.base + (i + (spiral ? 0.45 : 0.5)) * rise;
      } else {
        margin = spiral ? Math.abs(x - turnX) : Math.max(z - room.z1 + 2, room.z0 + 2 - z);
      }
    } else if (room.id === 'gym' && floor > 0) {
      margin = 5 - Math.max(Math.abs(x), Math.abs(z - 80));
    }
    if (margin < 0.005) return;
    const lift = Math.max(0, y - floor);
    if (lift > 0.26) return;
    const spread = Math.min(0.15, lift * 1.4);
    const t = this.transform;
    const top = room.id === 'court' || surfaceAt(x, z) === 'carpet' ? 0.022 : 0.004;
    t.position.set(x, floor + top, z);
    t.rotation.y = yaw ?? 0;
    const scale = Math.min(1, 2 * margin / (Math.max(width, depth) + spread));
    t.scale.set((width + spread) * scale, 1, (depth + spread) * scale);
    t.updateMatrix();
    this.density.setX(this.mesh.count, strength * Math.exp(-13 * lift));
    this.mesh.setMatrixAt(this.mesh.count++, t.matrix);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
