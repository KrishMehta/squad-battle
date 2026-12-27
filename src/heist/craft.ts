import * as T from 'three';

import { Batch, random, type Kit, type Swatch, type XYZ } from '../scene/kit';
import { floorPlan } from './campus';
import type { placeCounters } from './counters';
import { campaignMap, dispatch, sheet, stamp, texture, type Pen } from './paper';

export const half = Math.PI / 2;
export const gold = 0xffcf79, walnut = 0x99604a, oak = 0xc99366, smoke = 0x65504a;
export const stone = 0xb5aeaa, pale = 0xe5d4b9;
export const unit: XYZ = [1, 1, 1];

// Author furniture and wall details in their own frame with the front
// toward +Z, then bake the static pieces into the room's material batches.
export class Frame {
  c: number;
  s: number;
  spin: T.Quaternion;
  constructor(readonly b: Batch, readonly x: number, readonly y: number, readonly z: number, readonly yaw = 0) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.spin = new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP, yaw);
  }

  at(x: number, y: number, z: number): XYZ {
    return [this.x + this.c * x + this.s * z, this.y + y, this.z + this.c * z - this.s * x];
  }

  box(m: Swatch, x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff,
    bevel = 0, roll = 0, scale = 1.8) {
    const q = roll ? this.spin.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), roll)) : this.spin;
    const horizontal = h < Math.min(w, d);
    this.b.box(m, this.at(x, y, z), [w, h, d], bevel, color, q,
      [Math.max(0.06, w / scale), Math.max(0.06, (horizontal ? d : h) / scale),
        Math.abs(x * 3.89 + this.x * 0.27) % 1, Math.abs(y * 5.7 + z * 6.7) % 1]);
  }

  rod(m: Swatch, a: XYZ, b: XYZ, r: number, color = 0xffffff, n = 8, ratio = 1) {
    this.b.rod(m, this.at(...a), this.at(...b), r, n, color, ratio);
  }

  ring(m: Swatch, x: number, y: number, z: number, r: number, wire: number, color: number,
    horizontal = false, span = 2 * Math.PI) {
    const q = horizontal ? new T.Quaternion().setFromEuler(new T.Euler(half, 0, 0)) : this.spin;
    this.b.hoop(m, this.at(x, y, z), r, wire, q, 20, 5, color, span);
  }
}

function rug() {
  const c = sheet(512, 1024);
  c.fillStyle = '#702933';
  c.fillRect(0, 0, 512, 1024);
  c.lineWidth = 2;
  c.strokeStyle = '#bf8e50';
  for (const r of [7, 12, 22, 44, 48]) c.strokeRect(r, r, 512 - 2 * r, 1024 - 2 * r);
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 49; j++) {
      const x = i * 20 + 26, y = j * 20 + 28;
      c.fillStyle = (i + j) % 2 ? '#692127' : '#81323a';
      if (x < 45 || y < 45 || x > 468 || y > 980) c.fillStyle = '#bd965b';
      c.beginPath();
      c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y);
      c.fill();
    }
  }
  c.save();
  c.translate(256, 512);
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.beginPath(); c.moveTo(-46, 68); c.lineTo(0, 185); c.lineTo(46, 68); c.stroke();
  }
  c.restore();
  stamp(c, 256, 512, 178, '#d2a45f');
  const rand = random(2349);
  for (let i = 0; i < 88000; i++) {
    c.fillStyle = rand() < 0.5 ? '#28151435' : '#dea5891d';
    c.fillRect(rand() * 512, rand() * 1024, 3, 1.5);
  }
  return c;
}

function plaque(name: string) {
  const c = sheet(640, 124);
  c.fillStyle = '#251f1c';
  c.fillRect(0, 0, 640, 124);
  c.lineWidth = 3; c.strokeStyle = '#b88b4f';
  c.strokeRect(7, 7, 626, 110);
  c.strokeRect(13, 13, 614, 98);
  c.font = '600 44px Cinzel Variable, Georgia';
  c.fillStyle = '#ffe7af'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(name.toUpperCase(), 320, 65, 560);
  return c;
}

export function falloff(warm = false) {
  const pen = sheet(128, 128);
  const g = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, warm ? '#fffbe2ff' : '#ffffffff');
  g.addColorStop(0.12, warm ? '#ffbf60a0' : '#ffffffdd');
  g.addColorStop(0.4, warm ? '#f373240f' : '#ffffff9b');
  g.addColorStop(1, '#ffffff00');
  pen.fillStyle = g;
  pen.fillRect(0, 0, 128, 128);
  return texture(pen);
}

export class Atelier {
  setCounters?: ReturnType<typeof placeCounters>;
  private readonly prints = new Map<string, T.Material>();
  readonly geometry = new T.PlaneGeometry();
  readonly shade = new T.MeshBasicMaterial({ color: 0x120c10, map: falloff(), opacity: 0.72,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  readonly glow = new T.SpriteMaterial({ map: falloff(true), blending: T.AdditiveBlending,
    transparent: true, depthWrite: false, opacity: 0.86, color: 0xffbc66 });
  readonly sheets = new Map<string, Pen>();
  readonly scroll: T.MeshStandardMaterial;
  readonly globe: T.MeshStandardMaterial;
  readonly wool: T.MeshStandardMaterial;
  readonly ink: T.MeshStandardMaterial;
  readonly shine: T.MeshBasicMaterial;

  constructor(readonly kit: Kit, readonly clock: T.IUniform<number>, readonly quality: number) {
    this.scroll = this.print('campus', floorPlan);
    this.globe = this.print('war', campaignMap);
    this.wool = this.print('wool', rug);
    this.ink = this.print('bundles', () => dispatch('Field returns', 'Registry', 'All dispatches go to the command level before the third watch. Record the time of each departure. No further copies are authorised.'));
    this.shine = new T.MeshBasicMaterial({ color: 0xffd9ad, transparent: true, opacity: 0.35, depthWrite: false });
  }

  print(key: string, draw: () => Pen) {
    if (!this.prints.has(key)) {
      const pen = draw();
      const map = texture(pen);
      const material = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.79,
        emissive: 0xffe0b3, emissiveMap: map, emissiveIntensity: 0.043 });
      this.sheets.set(key, pen);
      this.prints.set(key, material);
    }
    return this.prints.get(key)! as T.MeshStandardMaterial;
  }

  panel(root: T.Object3D, material: T.Material, p: XYZ, w: number, h: number, yaw = 0, pitch = 0, roll = 0) {
    const mesh = new T.Mesh(this.geometry, material);
    mesh.position.set(...p);
    mesh.rotation.set(pitch, yaw, roll, 'YXZ');
    mesh.scale.set(w, h, 1);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }

  sign(root: T.Object3D, f: Frame, title: string, y: number, z: number, w = 2.6) {
    const material = this.print('plaque' + title, () => plaque(title));
    material.emissiveIntensity = 0.29;
    return this.panel(root, material, f.at(0, y, z), w, w * 0.194, f.yaw);
  }

  halo(root: T.Object3D, p: XYZ, radius = 1.8) {
    const mesh = new T.Sprite(this.glow);
    mesh.position.set(...p);
    mesh.scale.setScalar(radius);
    root.add(mesh);
    return mesh;
  }

  shadow(root: T.Object3D, p: XYZ, w: number, d: number) {
    return this.panel(root, this.shade, p, w, d, 0, -half);
  }

  dispose() {
    for (const m of [...this.prints.values(), this.glow, this.shade, this.shine]) {
      (m as T.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
    this.geometry.dispose();
  }
}
