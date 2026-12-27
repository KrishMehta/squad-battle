import * as T from 'three';

import { Batch } from '../scene/kit';
import { mapX, mapY, stairX } from './campus';
import { Frame, gold, type Atelier } from './craft';
import type { Way } from './squad';

// A pair of carved dragon counters faces opposite ways on the table.
// The blue ring marks the ascent and the amber ring the withdrawal.
function counter(art: Atelier, away: boolean) {
  const piece = new T.Group(), b = new Batch(), f = new Frame(b, 0, 0, 0);
  const enamel = away ? 0xb46112 : 0x125281;
  const metal = away ? 0xecbb6e : 0xcdd3d6;
  const surface = away ? 'brass' : 'iron';
  const rim = away ? 0xbc7b41 : 0x848c9b;
  piece.name = away ? 'Return counter' : 'Approach counter';
  for (const [base, top, r, taper, tone] of [
    [0, 9, 62, 1, rim], [9, 19, 65, 0.89, metal], [25, 31, 54, 0.91, metal],
    [31, 62, 49, 0.49, rim], [62, 68, 33, 0.9, metal], [68, 73, 28, 0.78, metal]
  ]) {
    f.rod(surface, [0, base / 1000, 0], [0, top / 1000, 0], r / 1000, tone, 24, taper);
  }
  f.rod('paint', [0, 0.018, 0], [0, 0.026, 0], 0.057, enamel, 24);
  const silhouette = new T.Shape();
  silhouette.moveTo(-24, 0);
  silhouette.quadraticCurveTo(-14, 33, -43, 58);
  for (const [x, y] of [[-29, 55], [-52, 79], [-32, 71], [-55, 100], [-29, 86], [-50, 118],
    [-14, 95], [14, 91], [26, 76], [49, 62], [53, 53], [44, 44], [15, 51], [40, 37], [26, 36], [7, 44]]) {
    silhouette.lineTo(x, y);
  }
  silhouette.bezierCurveTo(-9, 32, 26, 21, 23, 0);
  silhouette.closePath();
  const shape = new T.ExtrudeGeometry(silhouette, { depth: 20, bevelSize: 2.3, bevelThickness: 4.5, bevelSegments: 2 });
  b.put(shape, surface, [0, 0.068, -0.01], [0.001, 0.001, 0.001], [0, 0, 0], metal);
  shape.dispose();
  for (const side of [-1, 1]) {
    const z = 0.014 * side;
    f.rod('brass', [0.011, 0.146, z], [0.011, 0.146, z * 1.14], 0.0068, gold, 10);
    f.rod('paint', [0.011, 0.146, z * 1.14], [0.011, 0.146, z * 1.24], 0.004, enamel);
    f.rod(surface, [-0.008, 0.153, z], [-0.037, 0.192, z * 2], 0.009, rim, 8, 0.01);
    for (let i = 0; i < 5; i++) {
      const x = 0.006 - 0.0017 * i;
      f.rod(surface, [x - 0.011, 0.082 + i * 0.007, z], [x + 0.01, 0.091 + i * 0.007, z], 0.0017, rim);
    }
  }
  b.bake(art.kit, piece);
  art.shadow(piece, [0, 0.002, 0], 0.235, 0.218);
  return piece;
}

export function placeCounters(art: Atelier, root: T.Group, f: Frame, h: number) {
  const pieces = [counter(art, false), counter(art, true)];
  root.add(...pieces);
  let last = '';
  return (entry: Way, exit: Way) => {
    const key = entry + exit;
    if (last === key) return;
    last = key;
    for (const [i, way] of [entry, exit].entries()) {
      const side = i ? 1 : -1;
      const x = 3.13 * (mapX(stairX[way]) / 1400 - 0.5);
      const z = 2.06 * (mapY(-21) / 920 - 0.5);
      const dx = entry === exit ? side * 0.074 : 0;
      const piece = pieces[i];
      piece.position.set(...f.at(x + dx, h + 0.013, z + 0.034 * side));
      piece.rotation.y = f.yaw + (i ? Math.PI : 0) + 0.42;
    }
  };
}
