import * as T from 'three';

import { dragons, type Dragon } from '../drake/bonds';
import { Shell } from '../drake/loft';
import type { Flock, Mount } from './flock';

// The anonymous opposing patrols wear closed, crested helmets and a split
// red surcoat. None takes a named cadet's portrait or bond.
const patrol = [
  [dragons.Feirge, 0x9c7564, 0xd3a578, 0x4e393b, 0xb56444, 0.94],
  [dragons.Cath, 0x4c555d, 0x969ea7, 0x32363e, 0x697582, 1.01],
  [dragons.Aotrom, 0xa4382d, 0xc97650, 0x62231c, 0xc14a2d, 1.04],
  [dragons.Glane, 0x9c634a, 0xdaa863, 0x4e321e, 0xa45133, 0.98]
] as const;

export function courser(index: number): Dragon {
  const [body, hide, plate, back, wing, scale] = patrol[index - 11];
  return { ...body, hide, plate, back, wing, scale, bulk: 0.91, horn: 0x41322e, tip: 0xdcad72 };
}

export function redGuard(m: Mount, index: number) {
  const body = new Shell();
  const black = 0x171923, red = 0xbb2719, iron = 0x686462, brass = 0xd6ad69;
  const height = 1.43;
  body.ellipsoid([0, 0, 0], [0.69, 0.18, 0.67], 0, black, 10);
  body.ellipsoid([0, 0.35, 0.09], [0.21, 0.39, 0.16], 0, black, 10, [0.29, 0, 0]);
  body.ellipsoid([0, 0.54, 0.126], [0.26, 0.18, 0.21], 0, red, 10);
  body.ellipsoid([0, 0.856, 0.22], [0.134, 0.173, 0.147], 0, iron, 10);
  body.ellipsoid([0, 0.893, 0.292], [0.142, 0.045, 0.088], 0, black, 8);
  body.ellipsoid([0, 1, 0.17], [0.046, 0.091, 0.237], 0, index % 2 ? red : brass, 9, [0.21, 0, 0]);
  for (const k of [-1, 1]) {
    body.sweep([[k * 0.21, 0.12, 0, 0.13], [k * 0.5, -0.13, 0.45, 0.108],
      [k * 0.64, -0.54, 0.25, 0.085]], 7, black, 0);
    body.sweep([[k * 0.19, 0.58, 0.13, 0.083], [k * 0.24, 0.32, 0.27, 0.076],
      [k * 0.16, 0.33, 0.52, 0.044]], 7, black, 0);
    body.ellipsoid([k * 0.224, 0.57, 0.12], [0.12, 0.12, 0.16], 0, iron, 8);
    body.ellipsoid([k * 0.56, -0.117, -0.27], [0.11, 0.35, 0.49], 0, red, 8, [0, 0, k * 0.38]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(body.pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(body.color, 3));
  geo.setIndex(body.index);
  geo.computeVertexNormals();
  const rider = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true }));
  rider.position.set(0, height, -1.04);
  m.beast.bones[m.beast.core].add(rider);
  m.root.name = 'First Wing ' + (index - 10);
}

