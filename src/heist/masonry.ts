import * as T from 'three';

import { Batch, random, type XYZ } from '../scene/kit';
import { flagTexture } from '../emblem';
import { Atelier, Frame, gold, half, oak, pale, smoke, stone, walnut } from './craft';
import { ceiling, chamber, rooms, turnX, turnZ, type Chamber, type Opening, type Wall } from './plan';

const blue = 0x948e89;
const ash = 0x8e8176;

function archStone(f: Frame, center: number, spring: number, r: number, width: number, depth: number) {
  const steps = 13;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * Math.PI / steps;
    f.box('stone', center + Math.cos(t) * r, spring + Math.sin(t) * r, 0,
      i === 6 ? width * 1.45 : width, r * 3.43 / steps, depth + (i % 2) * 0.02, i % 3 ? stone : pale, 0, t);
  }
  f.ring('stone', center, spring, 0, r - width * 0.46, 0.086, ash, false, Math.PI);
}

// A separate stone spandrel closes the space above the arch without
// painting a false sky. The tracery crosses an actual hole in the wall.
function spandrel(f: Frame, x: number, y: number, r: number, thickness = 0.47) {
  const arc = new T.Shape();
  arc.moveTo(-r, 0); arc.lineTo(-r, r + 0.035);
  arc.lineTo(r, r + 0.035); arc.lineTo(r, 0);
  arc.absarc(0, 0, r, 0, Math.PI, false);
  const g = new T.ExtrudeGeometry(arc, { depth: thickness, bevelEnabled: false, curveSegments: 9 });
  f.b.put(g, 'granite', f.at(x, y, -thickness / 2), [1, 1, 1], f.spin, stone, [0.3, 0.3]);
  g.dispose();
}

function casement(f: Frame, center: number, y: number, w: number, h: number, grand: boolean) {
  const r = w / 2, spring = y + h - r;
  archStone(f, center, spring, r + 0.07, 0.23, 0.71);
  spandrel(f, center, spring, r);
  f.box('stone', center, y, 0, w + 0.98, 0.21, 0.88, pale, 0.015);
  f.box('stone', center, y - 0.18, 0, w + 0.65, 0.19, 0.69, blue);
  for (const k of [-1, 1]) {
    f.box('stone', center + k * (r + 0.074), (y + spring) / 2, 0, 0.29, spring - y, 0.69, stone);
    f.rod('stone', [center + k * r, y, 0], [center + k * r, spring, 0], 0.134, pale, 9);
    f.box('stone', center + k * (r + 0.062), spring, 0, 0.48, 0.22, 0.8, pale);
    f.ring('iron', center + k * r / 2, spring - 0.2, 0, r / 2, 0.042, 0xaaada3, false, Math.PI);
    f.ring('brass', center + k * r / 2, spring + 0.016, 0, r * 0.198, 0.027, gold);
  }
  f.ring('stone', center, spring + r * 0.48, 0, r * 0.38, 0.062, pale);
  for (let i = 0; i < 4; i++) {
    const a = i * half;
    f.ring('iron', center + r * 0.147 * Math.cos(a), spring + r * (0.48 + 0.147 * Math.sin(a)), 0,
      r * 0.152, 0.021, gold);
  }
  f.box('stone', center, (y + spring) / 2, 0, 0.114, spring - y, 0.21, pale);
  for (const dx of [-0.5, 0.5]) f.box('iron', center + dx * r, (y + spring) / 2, 0, 0.042, spring - y, 0.048);
  for (let py = spring - 0.19; py > y; py -= 1.01) {
    f.box('iron', center, py, 0, w, 0.037, 0.062);
    if (grand) for (const side of [-1, 1]) {
      for (let i = -2; i < 2; i++) {
        const sy = Math.max(y, py - 1);
        f.rod('iron', [center + i * r / 2, side === 1 ? sy : py, 0], [center + (i + 1) * r / 2, side === 1 ? py : sy, 0],
          0.008, 0x9a9b95, 4);
      }
    }
  }
}

export function wall(b: Batch, w: Wall) {
  if (w.owner.id === 'gym' || w.other?.id === 'gym') return;
  const f = new Frame(b, w.x, w.y, w.z, w.side ? -half : 0);
  const len = w.side ? w.d : w.w;
  const tall = w.owner.id === 'office', stairs = w.owner.room === 'stairs';
  const court = w.owner.id === 'court' || w.other?.id === 'court';
  const windows = w.outside && len >= 6.2 && !stairs && !court;
  const skin = (x: number, y: number, width: number, h: number) => {
    if (width > 0.001 && h > 0.001) f.box('granite', x, y + h / 2, 0, width, h, 0.46, 0xd2cfca, 0, 0, 3.2);
  };
  if (windows) {
    const count = tall ? 3 : Math.max(1, Math.floor(len / 6.5));
    const size = len / count, width = Math.min(size * 0.56, tall ? 4.4 : 3.12);
    const sill = tall ? 0.89 : w.owner.id === 'walk' ? 0.95 : 1.64;
    const height = Math.min(tall ? 6.3 : 4.59, w.h - sill - 0.83);
    skin(0, 0, len, sill);
    skin(0, sill + height, len, w.h - height - sill);
    for (let i = 0; i < count; i++) {
      const x = -len / 2 + (i + 0.5) * size;
      const flank = (size - width) / 2;
      for (const side of [-1, 1]) skin(x + side * (width + flank) / 2, sill, flank, height);
      casement(f, x, sill, width, height, tall);
    }
  } else skin(0, 0, len, w.h);
  for (const h of [0.18, 0.43, w.h - 0.5]) {
    f.box('stone', 0, h, 0, len + 0.014, h === 0.18 ? 0.36 : 0.14, h === 0.18 ? 0.69 : 0.61, h === 0.43 ? pale : ash,
      0, 0, 2.8);
  }
  if (court) {
    for (let k = 0; k < Math.floor(len / 2.4); k++) {
      f.box('granite', -len / 2 + 1.1 + k * 2.4, w.h + 0.57, 0, 1.18, 1.3, 0.81, stone);
    }
  }
  if (stairs || len < 3.45) return;
  const spacing = len / Math.max(1, Math.ceil(len / 7));
  for (let x = -len / 2; x < len / 2 - 0.2; x += spacing) {
    if (windows) break;
    f.box('stone', x + 0.34, w.h / 2, 0, 0.45, w.h, 0.76, stone, 0, 0, 1.35);
    for (const h of [0.32, 0.71, w.h - 0.87]) f.box('stone', x + 0.34, h, 0, 0.62, 0.25, 0.94, pale);
  }
}

export function lintel(b: Batch, o: Opening, root: T.Group, art: Atelier) {
  if (o.id === 'gym' || o.id === 'start') return;
  const yaw = o.side ? -half : 0;
  const f = new Frame(b, o.x, o.y, o.z, yaw);
  const h = o.door ? 3 : 4.25;
  const r = o.width / 2;
  const front = chamber(o.x + (o.side ? -0.2 : 0), o.z + (o.side ? 0 : 0.2))!;
  const back = chamber(o.x + (o.side ? 0.2 : 0), o.z + (o.side ? 0 : -0.2))!;
  const top = Math.max(ceiling(front), ceiling(back)) - o.y;
  const rise = o.door ? 0 : r;
  if (top > h + rise) f.box('granite', 0, (top + h + rise) / 2, 0, o.width + 0.007, top - h - rise, 0.458,
    0xd2cfc8, 0, 0, 3.2);
  if (!o.door) spandrel(f, 0, h, r);
  for (const side of [-1, 1]) {
    f.box('stone', side * (r + 0.15), h / 2, 0, 0.37, h, 0.79, stone, 0, 0, 1.25);
    f.rod('stone', [side * (r + 0.05), 0, 0.31], [side * (r + 0.05), h, 0.31], 0.116, pale);
    for (const y of [0.14, h - 0.16]) f.box('stone', side * (r + 0.158), y, 0, 0.52, 0.27, 1, pale, 0.021);
  }
  if (o.door) {
    f.box('stone', 0, h + 0.2, 0, o.width + 0.92, 0.41, 0.86, pale, 0.027);
    for (const k of [-1, 1]) f.box('brass', 0, h + 0.049, 0.448 * k, o.width + 0.11, 0.034, 0.055, gold);
  }
  archStone(f, 0, h, r + 0.14, 0.33, 0.83);
  for (const [k, r] of [[1, back], [-1, front]] as const) {
    const frame = new Frame(b, o.x, o.y, o.z, yaw + (k === 1 ? 0 : Math.PI));
    const y = h + (o.door ? 0.21 : o.width * 0.35);
    if (!o.door && o.width > 2.2) {
      frame.box('timber', 0, y, 0.1, o.width + 0.26, 0.62, 0.16, walnut);
    }
    art.sign(root, frame, r.name, y, o.door ? 0.457 : 0.19, o.door ? o.width * 0.96 : 2.9);
  }
}

function spiral(b: Batch) {
  const steps = 42;
  const low = 6;
  b.rod('granite', [turnX, low, turnZ], [turnX, 20.99, turnZ], 4.55, 40, stone);
  for (let i = 0; i < steps; i++) {
    const theta = Math.PI * (i + 0.5) / steps;
    const frame = new Frame(b, turnX, low, turnZ, -theta);
    const h = 6 * (i + 0.45) / steps;
    // Between the risers a radial wedge covers the longer outside arc.
    const d = 10.98 / Math.max(Math.sin(theta), Math.abs(Math.cos(theta)));
    const width = 2 * d * Math.tan(Math.PI / (2 * steps));
    frame.box('stone', 0, h - 0.18, (4.1 + d) / 2, width, 0.36, d - 4.1, i % 2 ? pale : stone);
    frame.box('brass', 0, h + 0.005, 4.97, 0.62, 0.015, 0.07, gold);
    const x = turnX - Math.sin(theta) * 4.89, z = turnZ + Math.cos(theta) * 4.89;
    const next = theta + Math.PI / steps;
    if (i % 2 === 0) b.rod('iron', [x, low + h, z], [x, low + h + 0.88, z], 0.055);
    if (i < steps - 1) b.rod('brass', [x, low + h + 0.88, z],
      [turnX - Math.sin(next) * 4.89, low + h + 0.88 + 6 / steps, turnZ + Math.cos(next) * 4.89], 0.066, 8, gold);
  }
  for (const k of [-1, 1]) {
    b.box('stone', [-35.5, 5.88 + (k === -1 ? 6 : 0), -83 + 7.66 * k], [9, 0.24, 6.72], 0, stone, [0, 0, 0], [3.4, 2.2]);
  }
  b.box('granite', [-35.75, 13.5, -83], [8.68, 15, 8.7], 0, stone, [0, 0, 0], [3, 5]);
}

function crossedSwords(f: Frame) {
  // Crossed blades behind a bronze boss. Keep the hilts outside
  // the shield so that the silhouette reads from the lower landing.
  for (const k of [-1, 1]) {
    const z = 0.069 + k * 0.033;
    const angle = k * 0.682;
    f.box('stone', -0.03 * k, 0.038, z, 0.151, 2.45, 0.036, 0xf1fbff, 0, angle);
    f.box('brass', -0.03 * k, 0.038, z + 0.02, 0.026, 2.42, 0.011, gold, 0, angle);
    f.rod('stone', [-0.794 * k, 0.976, z], [-1.026 * k, 1.263, z], 0.079, pale, 4, 0.04);
    f.rod('brass', [0.504 * k, -1.105, z], [0.981 * k, -0.71, z], 0.042, gold, 7);
    f.rod('timber', [0.737 * k, -0.909, z], [0.979 * k, -1.207, z], 0.048, oak, 8);
    f.rod('brass', [0.979 * k, -1.207, z], [1.037 * k, -1.276, z], 0.075, gold, 8);
  }
  f.rod('iron', [0, 0, 0.092], [0, 0, 0.135], 0.686, 0xe7deca, 20);
  f.ring('brass', 0, 0, 0.145, 0.642, 0.048, gold);
  f.rod('brass', [0, 0, 0.131], [0, 0, 0.235], 0.208, gold, 10, 0.56);
  for (let i = 0; i < 8; i++) {
    const x = Math.sin(i * Math.PI / 4), y = Math.cos(i * Math.PI / 4);
    f.rod('brass', [x * 0.243, y * 0.243, 0.146], [x * 0.563, y * 0.563, 0.146], 0.079, gold, 4, 0.06);
  }
}

function grandStair(b: Batch, room: Chamber, root: T.Group, art: Atelier) {
  const rise = ceiling(room) - room.base;
  const spacing = (room.z1 - room.z0) / 5;
  const x = (room.x1 - room.x0) / 2 - 0.246;
  for (const k of [-1, 1]) {
    // Carry each ceiling truss onto a pier behind the handrail. The
    // arches climb with the stair, one bay for each Wing.
    for (let i = 0; i < 5; i++) {
      const d = spacing * (i + 0.5), low = Math.max(0, (d - 2) / 3);
      const pier = new Frame(b, k * x, room.base, room.z1 - d, -k * half);
      pier.box('stone', 0, (rise + low) / 2, 0, 0.414, rise - low + 0.26, 0.129, stone);
      pier.rod('stone', [0, low + 2.1, 0.049], [0, rise - 2.37, 0.049], 0.129, pale, 10);
      for (const y of [low + 2.094, low + 2.268, rise - 2.29, rise - 2.087]) {
        pier.box('stone', 0, y, 0.034, 0.589, 0.131, 0.313, pale);
      }
      if (i === 4) continue;
      const ground = low + spacing / 6;
      const bay = new Frame(b, k * x, room.base + ground, room.z1 - d - spacing / 2, -k * half);
      archStone(bay, 0, 3.73, spacing / 2, 0.267, 0.237);
      for (const side of [-1, 1]) {
        bay.box('stone', spacing / 2 * side, 3.712, 0.081, 0.513, 0.183, 0.328, pale);
        bay.box('brass', spacing / 2 * side, 3.589, 0.113, 0.479, 0.043, 0.308, gold);
      }
      if (k === (i % 2 ? 1 : -1)) {
        drape(art, root, b, bay.at(0, 5.4, 0.143), bay.yaw, 3.165, i).castShadow = false;
      } else crossedSwords(new Frame(b, ...bay.at(0, 3.71, 0.048), bay.yaw));
    }
    drape(art, root, b, [k * 4.46, 8.08, room.z1 - 0.483], Math.PI, 5.452, 3).castShadow = false;
    drape(art, root, b, [k * 4.52, 11.742, room.z0 + 0.437], 0, 3.646, 3).castShadow = false;
  }
  for (const y of [8.22, 8.55, 11.807]) {
    b.box('stone', [0, y, room.z1 - 0.297], [11.73, 0.164, 0.22], 0, pale);
  }
  crossedSwords(new Frame(b, 0, 10.17, room.z1 - 0.266, Math.PI));
}

function stair(b: Batch, room: Chamber, root: T.Group, art: Atelier) {
  if (room.id === 'spiral') return spiral(b);
  const grand = room.id === 'grand';
  const tile = grand ? new T.PlaneGeometry() : undefined;
  if (grand) grandStair(b, room, root, art);
  const w = room.x1 - room.x0;
  const rail = w / 2 - (grand ? 0.267 : 0.39);
  const f = new Frame(b, (room.x1 + room.x0) / 2, room.base, room.z1);
  const kind = room.surface === 'wood' ? 'timber' : 'stone';
  for (let i = 0; i < 36; i++) {
    const h = (i + 0.5) / 6, z = -2.25 - i * 0.5;
    f.box(kind, 0, h - 0.19, z, w, 0.38, 0.52, i % 2 ? pale : stone, 0, 0, 2.6);
    f.box('stone', 0, h - 0.049, z + 0.25, w, 0.085, 0.062, pale);
    for (const side of [-1, 1]) {
      const x = rail * side;
      if (i % 2 === 0) f.rod('iron', [x, h - 0.04, z], [x, h + 0.98, z], grand ? 0.025 : 0.057);
      const outer = side * (w / 2 - 0.82);
      if (tile) {
        // Inlay only the top faces, preserving the stone surface used by footsteps.
        const edge = 2.26 * side;
        b.put(tile, 'brass', f.at(outer, h + 0.0045, z), [0.105, 0.49, 1], [-half, 0, 0], gold);
        b.put(tile, 'stone', f.at(edge, h + 0.0025, z), [0.453, 0.502, 1], [-half, 0, 0], 0x475561);
        for (const dx of [-0.204, 0.204]) {
          b.put(tile, 'brass', f.at(edge + dx, h + 0.0045, z), [0.031, 0.499, 1], [-half, 0, 0], gold);
        }
        b.put(tile, 'stone', f.at(edge, h + 0.0045, z), [0.153, 0.153, 1], [-half, 0, Math.PI / 4], pale);
      } else f.box('brass', outer, h + 0.005, z, 0.105, 0.015, 0.49, gold);
    }
  }
  tile?.dispose();
  for (const k of [0, 1]) {
    f.box(kind, 0, 6 * k - 0.16, -1 - 20 * k, w, 0.32, 2.04, stone, 0, 0, 2.5);
    const x = rail * (2 * k - 1);
    f.rod('brass', [x, 0.96, -2], [x, 6.96, -20], grand ? 0.035 : 0.08, gold, 12);
  }
}

export function shell(b: Batch, room: Chamber, root: T.Group, art: Atelier) {
  const w = room.x1 - room.x0, d = room.z1 - room.z0, h = ceiling(room) - room.base;
  const x = (room.x0 + room.x1) / 2, z = (room.z0 + room.z1) / 2;
  const f = new Frame(b, x, room.base, z);
  const outside = room.id === 'court';
  if (room.room === 'stairs') stair(b, room, root, art);
  else {
    const material = room.surface === 'wood' ? 'timber' : outside ? 'grit' : 'cobble';
    f.box(material, 0, -0.19, 0, w, 0.38, d, outside ? 0xa59885 : room.surface === 'wood' ? 0xb58663 : 0xc2bcb2, 0, 0,
      material === 'timber' ? 2.6 : 3.95);
    if (outside) {
      f.box('cobble', 0, -0.046, 0, 8.45, 0.12, d, stone, 0, 0, 3.5);
      f.box('cobble', 0, -0.052, 0, w, 0.12, 7.95, pale, 0, 0, 3.5);
      for (const k of [-1, 1]) {
        f.box('cobble', k * 22.5, -0.041, 0, 7, 0.115, d, stone, 0, 0, 3.5);
        f.box('timber', k * 22.5, 7.8, 0, 7, 0.45, d, walnut, 0, 0, 2.9);
        for (let i = 0; i < 6; i++) {
          const arch = new Frame(b, k * 20.5, 0, -1.5 + i * 9, half);
          archStone(arch, 0, 3.29, 4.45, 0.52, 0.85);
        }
        f.box('stone', k * 20.5, 7.89, 0, 1.26, 0.42, d, pale, 0, 0, 1.8);
      }
    }
  }
  if (outside) return;
  f.box('timber', 0, h + 0.12, 0, w, 0.33, d, smoke, 0, 0, 2.95);
  const wide = w > d;
  const span = wide ? d : w, run = wide ? w : d;
  const frame = new Frame(b, x, room.base, z, wide ? half : 0);
  const n = Math.max(2, Math.round(run / 4.35));
  for (let i = 0; i < n; i++) {
    const dz = run * ((i + 0.5) / n - 0.5);
    frame.box('timber', 0, h - 0.24, dz, span, 0.54, 0.5, walnut, 0, 0, 2.72);
    for (const k of [-1, 1]) {
      frame.box('timber', k * (span / 2 - 0.96), h - 1.16, dz, 0.37, 2.6, 0.32, oak, 0, k * Math.PI / 4);
      frame.box('iron', k * (span / 2 - 1.61), h - 0.308, dz, 0.22, 0.59, 0.55);
    }
  }
  for (const k of [-1, 1]) frame.box('timber', k * span * 0.31, h - 0.2, 0, 0.34, 0.4, run, walnut, 0, 0, 2.65);
}

export function drape(art: Atelier, root: T.Group, b: Batch, p: XYZ, angle: number, length = 3.9, row = 1) {
  const f = new Frame(b, ...p, angle);
  const w = length * 0.374;
  f.rod('brass', [-w * 0.68, 0, 0], [w * 0.68, 0, 0], 0.061, gold);
  const geometry = new T.PlaneGeometry(w, length, 22, 6);
  const pos = geometry.attributes.position;
  if (row % 2) {
    const uv = geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, 1 - uv.getX(j));
  }
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.057 * Math.sin(pos.getX(i) * 17 + pos.getY(i) * 0.45));
  geometry.computeVertexNormals();
  const mat = art.print('wing' + row, () => flagTexture(row).getContext('2d')!);
  mat.alphaTest = 0.32;
  const mesh = new T.Mesh(geometry, mat);
  mesh.position.set(...f.at(0, -length / 2, 0));
  mesh.rotation.y = angle;
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
