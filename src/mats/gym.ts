import * as T from 'three';

import { Batch, random, type Kit, type XYZ } from '../scene/kit';
import { equipment } from './equipment';
import { gymObstacles } from './floor';
import { fightingMat, halo, standard, windowGlass } from './surfaces';

const half = Math.PI * 0.5;
const tau = Math.PI * 2;
const bays = [-9, -3, 3, 9];
const lintels = [-11.68, -6, 0, 6, 11.68];

function sideWall(b: Batch, root: T.Group, glass: T.MeshBasicMaterial, side: number) {
  const x = 15 * side;
  const angle: XYZ = [0, -side * half, 0];
  const wall = (z: number, y: number, w: number, h: number) =>
    b.box('granite', [x + side * 0.125, y, z], [w, h, 0.25], 0, 0xc4c6ca, angle, [w / 3.5, h / 3.5, z / 3.5, (y - h * 0.5) / 3.5]);
  wall(0, 1.18, 24, 2.36);
  wall(0, 8.72, 24, 0.8);
  wall(-11.375, 5.34, 1.25, 5.96);
  wall(11.375, 5.34, 1.25, 5.96);
  for (const z of [-6, 0, 6]) wall(z, 5.34, 2.5, 5.96);

  for (const z of bays) {
    const frame = new T.Shape();
    frame.moveTo(-1.75, 2.36);
    frame.lineTo(1.75, 2.36);
    frame.lineTo(1.75, 6.57);
    frame.absarc(0, 6.57, 1.75, 0, Math.PI, false);
    frame.closePath();
    const shape = new T.ShapeGeometry(frame, 14);
    const uv = shape.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.5 + 0.5, (uv.getY(i) - 2.36) / 5.96);
    const panes = new T.Mesh(shape, glass);
    panes.rotation.y = angle[1];
    panes.position.set(x + 0.023 * side, 0, z);
    root.add(panes);
    // The two spandrels meet the curved opening. Its actual stone bars and
    // tracery cast the moving shadows on the fighters and the floor.
    const filler = new T.Shape();
    filler.moveTo(-1.75, 6.57);
    filler.lineTo(-1.75, 8.32);
    filler.lineTo(1.75, 8.32);
    filler.lineTo(1.75, 6.57);
    filler.absarc(0, 6.57, 1.75, 0, Math.PI, false);
    const infill = new T.ShapeGeometry(filler, 14);
    b.put(infill, 'granite', [x, 0, z], [1, 1, 1], angle, 0xc2c5c9, [0.286, 0.286, z / 3.5, 0]);
    infill.dispose();
    const point = (s: number, y: number, inset = 0.125): XYZ => [x - side * inset, y, z + s];
    b.box('stone', point(0, 2.32), [0.45, 0.21, 4.1], 0.02, 0xcbc6b8);
    for (const s of [-1, 1]) {
      b.box('stone', point(1.75 * s, 4.475), [0.34, 4.36, 0.25], 0.017, 0xbbb8b0);
      b.box('stone', point(1.75 * s, 6.49), [0.43, 0.225, 0.46], 0.012, 0xd8cdb9);
      b.box('stone', point(0.83 * s, 4.43), [0.13, 4.16, 0.093], 0.009, 0x8a857e);
      b.hoop('stone', point(0.83 * s, 6.47), 0.82, 0.079, angle, 15, 6, 0x9e998d, Math.PI);
      b.hoop('brass', point(0.835 * s, 6.48), 0.289, 0.036, angle, 15, 6, 0xe0bc86);
    }
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (i + 0.5) / 15;
      b.box('stone', point(1.761 * Math.cos(a), 6.57 + 1.761 * Math.sin(a)), [0.37, 0.362, i === 7 ? 0.377 : 0.274],
        0.011, i % 2 ? 0xb1aca2 : 0xc7c2b9, [-a, 0, 0]);
    }
    for (const y of [3.91, 5.25, 6.46]) b.box('iron', point(0, y, 0.068), [0.069, 0.046, 3.45]);
    b.box('stone', point(0, 4.78), [0.2, 4.81, 0.152], 0.01, 0xacab9f);
    b.hoop('stone', point(0, 7.53), 0.575, 0.105, angle, 20, 7, 0xc3bfae);
    for (let i = 0; i < 4; i++) {
      b.hoop('iron', point(0.212 * Math.cos(i * half), 7.53 + 0.212 * Math.sin(i * half)), 0.215, 0.035, angle, 10, 5);
    }
  }
  for (const z of lintels) {
    b.box('stone', [14.77 * side, 4.52, z], [0.461, 9.04, 0.648], 0.042, 0xa59d93, [0, 0, 0], [0.31, 5.4]);
    b.rod('stone', [14.645 * side, 0.46, z], [14.645 * side, 8.35, z], 0.257, 10, 0xb4aea2);
    for (const h of [0.17, 0.44, 8.29, 8.57]) {
      b.box('stone', [14.72 * side, h, z], [0.61, 0.24, h < 0.36 ? 0.99 : 0.832], 0.034, 0xb7ad9f);
    }
  }
}

function endWall(b: Batch, root: T.Group, rose: T.MeshBasicMaterial, end: number, open: boolean) {
  const z = 12 * end;
  const center = (x: number, y: number, inset = 0.15): XYZ => [x, y, z - end * inset];
  b.box('granite', center(0, 6.6, -0.12), [30, 4.8, 0.24], 0, 0xcccbc2, [0, 0, 0], [8.57, 1.371]);
  for (const side of [-1, 1]) {
    b.box('granite', center(8.4 * side, 2.1, -0.12), [13.2, 4.2, 0.24], 0, 0xc5c2b7, [0, 0, 0], [3.77, 1.2]);
    const gable = new T.Shape();
    gable.moveTo(0, 9);
    gable.lineTo(15 * side, 9);
    gable.lineTo(0, 13);
    gable.closePath();
    const timber = new T.ShapeGeometry(gable);
    if (end > 0) timber.rotateY(Math.PI);
    b.put(timber, 'timber', center(0, 0, 0), [1, 1, 1], [0, 0, 0], 0x926c50, [0.43, 0.37]);
    timber.dispose();
    for (let i = 0; i < 9; i++) {
      b.box('stone', center(side * 2.023, (i + 0.5) * 4.2 / 9), [0.446, 0.461, 0.45], 0.016,
        i % 2 ? 0xd8c8ad : 0xbcb6a8);
    }
    if (!open) {
      for (let i = 0; i < 8; i++) {
        b.box('timber', center(side * (i + 0.5) * 0.225, 2.1, 0.04), [0.225, 4.2, 0.2], 0.018, 0xab7150);
      }
      for (const y of [0.33, 1.53, 3.79]) {
        b.box('iron', center(side * 0.922, y, 0.167), [1.723, 0.195, 0.061], 0.011);
        for (const x of [0.26, 0.61, 1, 1.4, 1.7]) {
          b.rod('brass', center(x * side, y, 0.195), center(x * side, y, 0.227), 0.033, 8);
        }
      }
      b.hoop('brass', center(side * 0.226, 1.653, 0.245), 0.13, 0.031);
    }
    for (const x of [4.95, 9.54, 13.98]) {
      b.box('timber', center(side * x, 5.59), [0.21, 6.8, 0.23], 0.013, 0x9a7860, [0, 0, 0], [0.34, 2.41]);
    }
    for (const x of [3.07, 7.23, 11.69]) {
      b.rod('brass', center(side * x - 1.36, 8.1, 0.3), center(side * x + 1.36, 8.1, 0.3), 0.045, 9);
    }
  }
  b.box('stone', center(0, 4.362), [4.68, 0.324, 0.61], 0.021, 0xc5b8a6, [0, 0, 0], [2.31, 0.32]);
  b.box('stone', center(0, 4.603), [4.99, 0.172, 0.71], 0.017, 0xd1c1ab);
  b.hoop('stone', center(0, 6.74), 1.665, 0.195, [0, 0, 0], 40, 8, 0xc3bba8);
  b.hoop('brass', center(0, 6.74, 0.321), 1.61, 0.04, [0, 0, 0], 40);
  const panes = new T.Mesh(new T.CircleGeometry(1.61, 48), rose);
  panes.position.set(...center(0, 6.74, 0.23));
  panes.rotation.y = end > 0 ? Math.PI : 0;
  root.add(panes);
}

function roof(b: Batch) {
  for (const side of [-1, 1]) {
    const slope = side * -Math.atan2(4, 15);
    b.box('timber', [side * 7.5, 11.1, 0], [15.7, 0.23, 24.2], 0, 0x957058, [0, 0, slope], [7.8, 12]);
    for (let i = 1; i <= 5; i++) {
      b.beam('timber', [side * i * 2.56, 12.65 - 0.685 * i, -12], [side * i * 2.56, 12.65 - 0.685 * i, 12],
        0.18, 0.24, 0, 0x93684c);
    }
  }
  for (const z of lintels) {
    b.beam('timber', [-15, 8.79, z], [15, 8.79, z], 0.398, 0.434, 0.021, 0xb98f65);
    b.box('timber', [0, 10.75, z], [0.43, 4.16, 0.4], 0.01, 0xbb8d62);
    for (const side of [-1, 1]) {
      b.beam('timber', [0, 12.731, z], [side * 15, 8.69, z], 0.405, 0.4, 0.014, 0xbb8e65);
      b.beam('timber', [side * 14.73, 6.1, z], [side * 10.13, 8.72, z], 0.31, 0.332, 0.016, 0xae8561);
      b.beam('timber', [side * 7.6, 8.83, z], [0, 11.87, z], 0.237, 0.28, 0, 0xa88266);
      for (const x of [0.29, 7.8, 10.2, 14.2]) {
        b.box('iron', [side * x, 8.79, z], [0.193, 0.472, 0.49], 0.02);
      }
    }
  }
}

function dress(root: T.Group, b: Batch) {
  const flags = Array.from({ length: 4 }, (_, i) => standard(i));
  const cloth: T.PlaneGeometry[] = [];
  for (const end of [-1, 1]) {
    for (const [i, x] of [-11.69, -7.23, -3.07, 3.07, 7.23, 11.69].entries()) {
      const width = Math.abs(x) < 4 ? 1.53 : 2.09;
      const geo = new T.PlaneGeometry(width, 5.21, 17, 15);
      const mesh = new T.Mesh(geo, flags[[1, 0, 3, 3, 2, 1][i]]);
      mesh.rotation.y = end > 0 ? Math.PI : 0;
      mesh.position.set(x, 8.1, end * 11.635);
      mesh.castShadow = mesh.receiveShadow = true;
      cloth.push(geo);
      geo.boundingSphere = new T.Sphere(new T.Vector3(0, -2.55, 0), 3.07);
      root.add(mesh);
    }
  }
  for (const side of [-1, 1]) {
    b.box('timber', [5.007 * side, 0.014, 0], [0.063, 0.035, 10.04], 0.011, 0x735142);
    b.box('timber', [0, 0.014, 5.007 * side], [10.04, 0.035, 0.063], 0.011, 0x735142);
  }
  return (time: number) => {
    for (let i = 0; i < cloth.length; i++) {
      const geo = cloth[i], { position, uv } = geo.attributes;
      const w = geo.parameters.width;
      for (let j = 0; j < position.count; j++) {
        const u = uv.getX(j), v = 1 - uv.getY(j);
        const fold = Math.sin(u * 24 + 0.71 * Math.sin(v * 3 + i));
        const ripple = Math.sin(time * 2.65 - v * 4.45 + u * 3.1 + i * 2);
        position.setXYZ(j, (u - 0.5) * w + v * 0.055 * ripple,
          -5.21 * v + 1.42 * Math.abs(u - 0.5) * v ** 7, 0.082 * fold + v * (0.09 + 0.091 * ripple));
      }
      position.needsUpdate = true;
      geo.computeVertexNormals();
    }
  };
}

function chandeliers(b: Batch, root: T.Group, night: boolean) {
  const light = halo(night);
  const sparks: T.Sprite[] = [];
  const flame = new T.SphereGeometry(1, 6, 5);
  function candle(x: number, y: number, z: number, scale: number) {
    b.rod('brass', [x, y - 0.04, z], [x, y + 0.046, z], 0.077 * scale, 8);
    b.rod('rope', [x, y, z], [x, y + 0.221 * scale, z], 0.047 * scale, 9, 0xffefbe);
    b.put(flame, 'ember', [x, y + 0.28 * scale, z], [0.029 * scale, 0.078 * scale, 0.029 * scale]);
  }
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      const x = side * 6.95, z = end * 6, y = 5.82;
      b.hoop('iron', [x, y, z], 1.376, 0.069, [half, 0, 0], 32);
      b.hoop('brass', [x, y + 0.15, z], 1.376, 0.026, [half, 0, 0], 32);
      b.chain([x, y + 1.6, z], [x, 8.67, z], 0.075, true);
      for (let i = 0; i < 12; i++) {
        const px = x + Math.cos(tau * i / 12) * 1.376;
        const pz = z + Math.sin(tau * i / 12) * 1.376;
        if (i % 4 === 0) b.rod('iron', [x, y + 1.63, z], [px, y + 0.06, pz], 0.021, 6);
        candle(px, y, pz, 1.18);
        if (i % 3 === 0) {
          const spot = new T.Sprite(light);
          spot.position.set(px, y + 0.363, pz);
          sparks.push(spot);
          root.add(spot);
        }
      }
      for (const j of [2.13, 9.45]) {
        b.box('iron', [j * side, 2.61, end * 11.53], [0.175, 0.72, 0.1]);
        b.beam('iron', [j * side, 2.35, end * 11.53], [j * side, 2.85, end * 11.07], 0.09);
        b.rod('brass', [j * side, 2.78, end * 11.07], [j * side, 2.97, end * 11.07], 0.06, 8, 0xd8a057, 2.2);
        candle(j * side, 2.97, end * 11.07, 1.33);
        const spot = new T.Sprite(light);
        spot.position.set(j * side, 3.34, end * 11.07);
        sparks.push(spot);
        root.add(spot);
      }
    }
  }
  flame.dispose();
  return (time: number) => {
    for (const [i, spot] of sparks.entries()) {
      const radius = 1.5 + 0.12 * Math.sin(time * 8.6 + i * 5.736) + 0.09 * Math.sin(time * 21.9 + i * 2);
      spot.scale.setScalar(radius);
    }
  };
}

export function buildGym(kit: Kit, options: { night: boolean; rearDoor?: boolean; quality?: number }) {
  const { night, rearDoor = true, quality = 2 } = options;
  const b = new Batch(), root = new T.Group(), rng = random(456);
  root.name = night ? 'Sparring gym after hours' : 'The mat challenges';
  const rose = windowGlass(night, true), glass = windowGlass(night, false);
  for (const side of [-1, 1]) {
    sideWall(b, root, glass, side);
    endWall(b, root, rose, side, night && (side > 0 || rearDoor));
  }
  const fabric = dress(root, b);
  const fire = chandeliers(b, root, night);
  roof(b);
  equipment(b);
  for (let i = 0; i < 60; i++) {
    b.box('timber', [-14.75 + i * 0.5, -0.061, 0], [0.499, 0.122, 24.04], 0,
      new T.Color(0xc8a685).multiplyScalar(0.85 + rng() * 0.21).getHex(), [0, 0, 0], [0.51, 9.9, rng(), rng()]);
  }
  b.bake(kit, root, !night);
  root.add(fightingMat(kit, quality));
  const kitMaterials = new Set<T.Material>(Object.values(kit.mat));
  let frame = -1;
  function update(t: number) {
    const next = Math.floor(t * (night ? 14 : 24));
    if (frame === next) return;
    frame = next;
    fabric(t);
    fire(t);
  }
  update(0);
  return {
    root, obstacles: gymObstacles, update,
    dispose() {
      root.removeFromParent();
      const materials = new Set<T.Material>();
      root.traverse(item => {
        if (item instanceof T.Mesh) item.geometry.dispose();
        if (item instanceof T.Mesh || item instanceof T.Sprite) materials.add(item.material);
      });
      for (const mat of materials) {
        if (kitMaterials.has(mat)) continue;
        if (mat instanceof T.MeshStandardMaterial) mat.normalMap?.dispose();
        if (mat instanceof T.SpriteMaterial || mat instanceof T.MeshBasicMaterial || mat instanceof T.MeshStandardMaterial)
          mat.map?.dispose();
        mat.dispose();
      }
      root.clear();
    }
  };
}

