import * as T from 'three';

import { createRider, type Rider, type RiderPose } from '../../rider';
import { dressHair } from '../../rider/hair';
import type { Point } from '../../sim/course';
import { floorY, surfaceAt } from '../plan';
import { angle, limit } from '../space';
import type { Dress, Wardrobe } from './livery';
import { Track } from './track';

export type Identity = {
  name: string;
  model: number;
  style?: Dress;
  portrait?: number;
  height?: number;
  detailed?: boolean;
  ghost?: boolean;
};

const tones = [
  0x3c2118, 0x9c7947, 0x301b16, 0x75371e, 0x79716b, 0x3e3127, 0x988779, 0x443428, 0x524336
];

function fitFace(rider: Rider, variant: number) {
  const owned: (T.BufferGeometry | T.Material)[] = [];
  const tint = new T.Color(tones[variant % tones.length]);
  const shape = Math.sin(variant * 2.17 + 1.7);
  const breadth = Math.cos(variant * 3.91 + 0.6);
  const old = variant >= 4 && variant < 7;
  for (const key of ['Face', 'Brow', 'Eyes', 'Lashes', 'Hair']) {
    const mesh = rider.group.getObjectByName(key) as T.SkinnedMesh;
    const geometry = mesh.geometry.clone();
    const { position, color } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const fade = limit((y - 1.43) / 0.106);
      const chin = limit((1.608 - y) / 0.089);
      const forehead = limit((y - 1.608) / 0.091);
      const full = key === 'Hair' ? 1 + 0.14 * Math.sin(0.7 + variant) : 1;
      const width = 1 + fade * (0.081 * breadth + chin * 0.097 * shape + (full - 1) * forehead);
      const drop = (y - 1.594) * 0.077 * shape + (old ? -0.005 * chin : 0);
      const bridge = limit(1 - Math.abs(x) / 0.028) * limit((-z - 0.092) / 0.052);
      position.setXYZ(i, x * width, y + fade * drop, z * (1 + fade * 0.057 * breadth) - 0.009 * bridge * shape);
      if (key === 'Hair' || key === 'Brow') {
        const luma = limit((color.getX(i) + color.getY(i) + color.getZ(i)) * 1.21, 0.03, 0.84);
        const k = (key === 'Brow' ? 0.43 : 0.79) + 1.6 * Math.sqrt(luma);
        color.setXYZ(i, limit(tint.r * k), limit(tint.g * k), limit(tint.b * k));
      }
      if (key === 'Face' && old) {
        // Shallow horizontal creases at the eyes and along the brow.
        const eye = limit((Math.abs(x) - 0.041) / 0.023) * Math.exp(-((y - 1.61) ** 2) * 3700);
        const brow = Math.exp(-((y - 1.654) ** 2) * 2900);
        const k = 1 - (0.18 * eye + 0.137 * brow) * (0.5 + 0.5 * Math.sin(840 * y + 127 * x * x));
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
      }
    }
    mesh.geometry = geometry;
    owned.push(geometry);
    if (key === 'Hair') {
      const mat = (mesh.material as T.MeshStandardMaterial).clone();
      dressHair(mat);
      mesh.material = mat;
      owned.push(mat);
    }
  }
  return owned;
}

const centre = new T.Vector3();
const normal = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const sphere = new T.Sphere(new T.Vector3(), 1.23);
const matrix = new T.Matrix4();

export class View {
  readonly frustum = new T.Frustum();
  readonly eye = new T.Vector3();
  quality = 0;
  now = 0;

  set(dt: number, camera: T.PerspectiveCamera, quality: number) {
    this.frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.eye.copy(camera.position);
    this.quality = quality;
    this.now += dt;
  }
}

export class Contacts {
  readonly mesh: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly transform = new T.Object3D();

  constructor(root: T.Group) {
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 st;
        void main() {
          st = uv - .5;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 st;
        void main() {
          float edge = smoothstep(0.,.51,length(st));
          gl_FragColor = vec4(.004,.003,.008,.74 * (1.-edge));
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, 176);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.name = 'Foot contact';
    root.add(this.mesh);
    this.clear();
  }

  clear() {
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  add(p: Point, size = 1) {
    const { x, y, z } = p;
    const dx = floorY(x - 0.1, z) - floorY(x + 0.1, z);
    const dz = floorY(x, z - 0.1) - floorY(x, z + 0.1);
    const t = this.transform;
    t.position.set(x, y + (surfaceAt(x, z) === 'carpet' ? 0.025 : 0.009), z);
    t.quaternion.setFromUnitVectors(up, normal.set(limit(dx, -0.11, 0.11), 0.2, limit(dz, -0.11, 0.11)).normalize());
    t.scale.set(size * 0.92, 1, size * 0.704);
    t.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, t.matrix);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}

export class Actor {
  private readonly altered: (T.BufferGeometry | T.Material)[];
  private readonly parts: T.Mesh[] = [];
  private readonly finish: T.SkinnedMesh[] = [];
  readonly track = new Track();
  private shadows = false;
  private seen = false;
  private interval = 0;
  private time = 0;
  gaze = 0;
  pitch = 0;
  nod = 0;
  signal = 0;
  speech = 0;
  readonly group: T.Group;

  constructor(readonly data: Identity, readonly rider: Rider, clothes: Wardrobe) {
    this.group = rider.group;
    this.group.name = data.name;
    this.group.scale.setScalar(data.height ?? 1);
    this.altered = data.portrait != null ? fitFace(rider, data.portrait) : [];
    if (data.ghost) rider.setGhost(true);
    else clothes.dress(rider, data.style ?? 'plain');
    this.group.traverse(m => {
      if (!(m instanceof T.Mesh)) return;
      if (m instanceof T.SkinnedMesh && m.morphTargetInfluences?.length) this.finish.push(m);
      m.castShadow = false;
      if (!['Brow', 'Eyes', 'Lashes', 'HeldBlade'].includes(m.name)) this.parts.push(m);
    });
    this.group.visible = false;
  }

  hide() {
    this.group.visible = false;
    this.seen = false;
  }

  /** Advance nearby cadets every frame and distant ones at a lower rate.
   * Occluded actors outside the view keep their AI positions in Operation. */
  place(view: View, p: Point, yaw: number, dt: number, contacts?: Contacts) {
    const { group, data } = this;
    sphere.center.set(p.x, p.y + 0.95, p.z);
    const d = view.eye.distanceTo(sphere.center);
    const shadow = !data.ghost && d < [3.4, 6, 10, 15][view.quality];
    const near = view.frustum.intersectsSphere(sphere);
    if (d > (view.quality > 0 ? 50 : 36) || (!near && !shadow)) {
      this.hide();
      return -1;
    }
    if (shadow !== this.shadows) {
      this.shadows = shadow;
      for (const part of this.parts) part.castShadow = shadow;
    }
    group.visible = true;
    group.position.copy(p);
    group.rotation.y = -yaw;
    if (near && d < 28) contacts?.add(p);
    this.interval += dt;
    const stride = d > 22 ? 0.128 : d > 11 ? 0.062 : 0;
    if (this.seen && this.interval < stride) return -1;
    const next = this.seen ? this.interval : Math.max(this.interval, 0.062);
    this.interval = 0;
    this.seen = true;
    return next;
  }

  hand(pose: RiderPose, side: number, x: number, y: number, z: number, weight: number,
    fingers: [number, number, number], palm: [number, number, number], curl: number) {
    if (weight < 0.006) return;
    const grip = { weight, fingers, palm, curl };
    const target = new T.Vector3(x, y, z).multiplyScalar(this.group.scale.y)
      .applyQuaternion(this.group.quaternion).add(this.group.position);
    if (side > 0) {
      pose.rightHand = target;
      pose.rightGrip = grip;
    } else {
      pose.leftHand = target;
      pose.leftGrip = grip;
    }
  }

  pose(dt: number, pose: RiderPose, target?: Point, speaking: boolean | number = false, smile = 0) {
    const pos = this.group.position;
    this.time += dt;
    const time = 14.9 * this.time;
    let yaw = 0;
    let pitch = 0;
    if (target) {
      const dx = target.x - pos.x, dz = target.z - pos.z;
      const h = (pose.state === 'crouch' ? 1.047 : 1.591) * this.group.scale.y;
      yaw = limit(angle(-Math.atan2(dx, -dz) - this.group.rotation.y), -1.14, 1.14);
      pitch = limit(Math.atan2(target.y - pos.y - h, Math.max(0.51, Math.hypot(dx, dz))), -0.73, 0.48);
    }
    const ease = 1 - Math.exp(-dt * 7.92);
    this.gaze += (yaw - this.gaze) * ease;
    this.pitch += (pitch - this.pitch) * ease;
    const voiced = typeof speaking === 'number';
    this.speech += (Number(speaking) - this.speech) * (voiced ? 1 - Math.exp(-dt * 32) : ease);
    pose.gazeYaw = (pose.gazeYaw ?? 0) + this.gaze * 0.81;
    pose.gazePitch = (pose.gazePitch ?? 0) + this.pitch * 0.87 + this.nod;
    this.rider.update(dt, pose);
    for (const part of this.finish) {
      const ids = part.morphTargetDictionary!, values = part.morphTargetInfluences!;
      if (ids.Glance != null && target) values[ids.Glance] = -0.42 * this.gaze;
      if (ids.Look != null && target) values[ids.Look] = this.pitch * 0.51;
      if (ids.Smile != null && smile > 0) values[ids.Smile] = Math.max(values[ids.Smile], smile);
      if (ids.Breathe != null) values[ids.Breathe] = Math.max(values[ids.Breathe], this.speech * (voiced ? 0.95 : 0.66 + 0.27 * Math.sin(time)));
    }
  }

  point(key: string) {
    return this.group.getObjectByName(key)!.getWorldPosition(centre);
  }

  dispose() {
    for (const item of this.altered) item.dispose();
    this.rider.dispose();
  }
}

export async function person(root: T.Group, dress: Wardrobe, data: Identity, quality: number) {
  const rider = await createRider(data.model, !data.detailed || quality === 0);
  if (data.detailed && quality > 0 && quality < 3) await rider.setLowCostume(true);
  const actor = new Actor(data, rider, dress);
  root.add(actor.group);
  return actor;
}
