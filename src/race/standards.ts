import * as T from 'three';

import { blade, wing } from '../emblem';
import type { Air } from '../scene/air';
import { makeFlag, updateFlags, type Flag } from '../scene/cloth';
import { Batch, random, V, type Kit, type XYZ } from '../scene/kit';
import { ease } from '../sim/course';
import { translate } from '../sim/land';
import type { RaceState } from './race';
import { finish, legs, type Mark } from './route';
import type { RaceTerrain } from './terrain';

const width = 7.6, drop = 16.4, spar = 9.6, finial = 5.38;
const up = V(0, 1, 0);
const axis = V();

// The flight judges hang these forked colours under two tethered kites.
// The same House of the Eyrie device is painted on the summit standards.
function damask(red: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 896;
  const c = canvas.getContext('2d')!;
  const gold = red ? '#f2c46f' : '#c39246';
  const ink = red ? '#ffedba' : '#242537';
  const base = red ? '#ab201b' : '#e2cba3';
  const dark = red ? '#520f1a' : '#65411d';
  c.fillStyle = base;
  c.fillRect(0, 0, 384, 896);
  for (const [inset, size] of [[6, 12], [23, 7], [34, 4]]) {
    c.lineWidth = size;
    c.strokeStyle = inset === 23 ? gold : dark;
    c.strokeRect(inset, -10, 384 - inset * 2, 920);
  }
  c.strokeStyle = gold;
  c.lineWidth = 4;
  c.strokeRect(51, 50, 282, 305);
  c.save();
  c.translate(54.5, 108);
  c.scale(1.25, 1.25);
  c.fillStyle = ink;
  c.fill(new Path2D(wing), 'evenodd');
  c.fill(new Path2D(blade), 'evenodd');
  c.translate(220, 0);
  c.scale(-1, 1);
  c.fill(new Path2D(wing), 'evenodd');
  c.restore();
  c.fillStyle = ink;
  c.fill(new Path2D('M192 276l9 43-9 19-9-19ZM192 396l17 77-17 48-17-48Z'));
  for (let j = 0; j < 3; j++) {
    c.lineWidth = j === 1 ? 17 : 3;
    c.strokeStyle = j === 1 ? ink : gold;
    const y = 450 + j * 31;
    c.stroke(new Path2D('M52 ' + y + 'l140 165 140-165'));
  }
  c.lineWidth = 5;
  c.strokeStyle = dark;
  c.stroke(new Path2D('M16 886L192 732 368 886'));
  c.globalCompositeOperation = 'destination-out';
  c.fill(new Path2D('M10 897L192 742 374 897Z'));
  const data = c.getImageData(0, 0, 384, 896);
  const rand = random(941);
  for (let p = 0; p < data.data.length; p += 4) {
    const grain = 0.93 + 0.13 * rand() + 0.028 * (p / 4 % 2);
    for (let k = 0; k < 3; k++) data.data[p + k] *= grain;
  }
  c.putImageData(data, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: red ? 0.47 : 0.12,
    roughness: 0.91, side: T.DoubleSide, alphaTest: 0.64
  });
}

function kite(kit: Kit) {
  const b = new Batch(), root = new T.Group();
  const peak: XYZ = [0, 4.98, -2.4], keel: XYZ = [0, 0.08, 0];
  const nose: XYZ = [0, 2.1, 1.52];
  const side = width * 0.5 + 0.3;
  const sail = new T.BufferGeometry();
  const vertices = [...peak, ...keel, ...nose, -side, 0, 0, side, 0, 0];
  sail.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  sail.setIndex([0, 3, 2, 2, 3, 1, 0, 2, 4, 2, 1, 4]);
  sail.computeVertexNormals();
  b.put(sail, 'leaf', [0, 0, 0], [1, 1, 1], [0, 0, 0], 0x333038);
  sail.dispose();
  b.rod('timber', [-side, 0, 0], [side, 0, 0], 0.113, 8, 0x95583c);
  b.rod('brass', peak, nose, 0.07, 7);
  b.rod('brass', nose, keel, 0.07, 7);
  for (const sign of [-1, 1]) {
    const tip: XYZ = [sign * side, 0, 0];
    b.rod('brass', tip, peak, 0.092, 8);
    b.rod('timber', tip, nose, 0.068, 6);
    b.rod('brass', tip, [sign * (side + 0.47), 0, 0], 0.185, 8, 0xffdda5, 0.028);
    b.rod('timber', tip, [0, -2.3, -2.8], 0.043, 5);
    for (let i = 0; i < 3; i++) {
      b.hoop('brass', [sign * (3.64 - i * 1.52), 0, 0], 0.135, 0.046, [0, Math.PI / 2, 0], 9, 4);
    }
  }
  b.rod('brass', peak, [0, finial, -2.4], 0.21, 10, 0xffffff, 2.48);
  b.bake(kit, root);
  return root;
}

type Standard = {
  flag: Flag;
  frame: T.Group;
  tether: T.Mesh;
  current?: Mark;
  side: number;
};

export class Standards {
  private readonly ivory = damask(false);
  private readonly red = damask(true);
  private readonly rack = new T.Group();
  private readonly poles: Standard[];
  private readonly flags: Flag[] = [];
  private readonly cord = new T.CylinderGeometry(0.042, 0.068, 1, 5);
  private readonly frame: T.Group;

  constructor(scene: T.Scene, kit: Kit, private ground: RaceTerrain) {
    // Rope uses the same vertex-tinted timber as the summit cordage.
    const fibres = new Float32Array(3 * this.cord.attributes.position.count);
    this.cord.setAttribute('color', new T.BufferAttribute(fibres.fill(0.71), 3));
    this.frame = kite(kit);
    // One previous gate, the active fork and the next turn. A pool keeps
    // the course independent of the total number of pennants and forks.
    this.poles = Array.from({ length: 12 }, (_, i) => {
      const frame = this.frame.clone();
      const tether = new T.Mesh(this.cord, kit.mat.rope);
      const flag = makeFlag(this.ivory, width, drop, 0);
      this.rack.add(frame, tether, flag.mesh);
      return { flag, frame, tether, side: i % 2 ? -1 : 1 };
    });
    this.rack.name = 'Judges’ standards';
    scene.add(this.rack);
  }

  private mount(p: Standard, mark: Mark) {
    const { flag, frame, tether, side } = p;
    const top = translate(mark, mark.yaw, 0, side * mark.width, spar);
    const at = translate(top, mark.yaw, 2.8, 0, -2.3);
    const anchor = translate(at, mark.yaw, 16, side * 14);
    anchor.y = Math.min(at.y - 3, this.ground.earth(anchor.x, anchor.z) - 3);
    axis.set(at.x - anchor.x, at.y - anchor.y, at.z - anchor.z);
    tether.position.copy(anchor).addScaledVector(axis, 0.5);
    tether.scale.y = axis.length();
    tether.quaternion.setFromUnitVectors(up, axis.normalize());
    frame.position.copy(top);
    frame.rotation.y = -mark.yaw;
    flag.mesh.material = mark.inside ? this.red : this.ivory;
    flag.mesh.position.copy(top);
    flag.mesh.rotation.y = -mark.yaw;
    flag.seed = mark.id * 4.7 + side * 1.8;
    flag.awake = false;
    p.current = mark;
  }

  private signal(air: Air, pole: Standard, s: RaceState, t: number) {
    const mark = pole.current!;
    const p = translate(pole.frame.position, mark.yaw, 2.4, 0, finial);
    const { x, y, z } = p;
    const red = mark.inside, id = mark.id * 1.37 + pole.side;
    const size = (mark.inside === s.cut ? 1 : 0.81) * (1 + 0.12 * Math.sin(14 * t + id));
    const opacity = ease((s.time - s.start + 0.31) / 0.59);
    air.flame.put(x, y + size * 1.5, z, size * 3.6, size * 3.2, opacity, id, 1, 1, 1);
    air.motes.put(x, y + 0.56, z, size * 7, size * 7, 0.79 * opacity, id, 3.8, 1.21, 0.28);
    const cap = (red && mark.id === 36 ? 4 : 11) * ease((s.time - s.start + 0.55) / 1.42);
    for (let k = 1; k < cap; k++) {
      const h = k + Math.sin(1.97 * t - 0.8 * k + id) * 0.53;
      const dx = h * (0.92 + s.gust * 0.73 + 0.24 * Math.sin(h - 2 * t));
      const a = 0.32 * (1 - k / 11) * opacity;
      air.plume.put(x + dx, y + h * 1.67, z - h * 0.56, 4.1 + h * 1.17, h + 5.4,
        a, id + k * 0.071, red ? 1.46 : 1.22, red ? 0.088 : 1.03, red ? 0.033 : 0.86);
    }
  }

  draw(s: RaceState, camera: T.Camera, sun: T.DirectionalLight, air: Air) {
    const t = s.intro + s.time;
    this.flags.length = 0;
    let count = 0;
    for (let i = Math.max(1, s.gate - 1); i <= Math.min(finish, s.gate + 1); i++) {
      const leg = legs[i];
      for (const mark of [leg.outside, leg.cut]) {
        if (!mark) continue;
        for (let n = 0; n < 2; n++) {
          const pole = this.poles[count++];
          if (mark !== pole.current) this.mount(pole, mark);
          const visible = camera.position.distanceToSquared(pole.frame.position) > 12;
          pole.frame.visible = pole.tether.visible = pole.flag.mesh.visible = visible;
          if (!visible) continue;
          this.flags.push(pole.flag);
          if (i === s.gate) this.signal(air, pole, s, t);
        }
      }
    }
    for (let i = count; i < this.poles.length; i++) {
      const p = this.poles[i];
      p.frame.visible = p.tether.visible = p.flag.mesh.visible = false;
    }
    updateFlags(this.flags, t, 1.8 + s.gust * 2.1, camera, sun);
    // The pennants face each bend. The common wall flag check only
    // covers unrotated cloth, so check the actual folds on a close pass.
    for (const { mesh } of this.flags) {
      if (!mesh.visible || camera.position.distanceToSquared(mesh.position) > 24 * 24) continue;
      mesh.worldToLocal(axis.copy(camera.position));
      const vertices = mesh.geometry.attributes.position;
      for (let j = 0; j < vertices.count; j++) {
        const x = axis.x - vertices.getX(j), y = axis.y - vertices.getY(j), z = axis.z - vertices.getZ(j);
        if (x * x + y * y + z * z > 7) continue;
        mesh.visible = false;
        break;
      }
    }
  }

  dispose() {
    this.rack.removeFromParent();
    for (const p of this.poles) p.flag.mesh.geometry.dispose();
    this.frame.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    this.cord.dispose();
    for (const material of [this.ivory, this.red]) {
      material.map?.dispose();
      material.dispose();
    }
  }
}
