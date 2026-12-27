import * as T from 'three';

import { Batch } from '../scene/kit';
import { Frame, gold, oak, walnut, type Atelier } from './craft';
import type { Opening } from './plan';
import { hinge, swing, type Leaf } from './space';

export function portal(o: Opening, art: Atelier) {
  const b = new Batch(), f = new Frame(b, o.width / 2, 0, 0);
  const root = new T.Group(), w = o.width;
  root.position.copy(hinge(o));
  root.name = o.name;
  f.box('timber', 0, 1.49, 0, w - 0.02, 2.98, 0.142, walnut);
  for (let i = 0; i < 9; i++) f.box('timber', w * ((i + 0.5) / 9 - 0.5), 1.49, 0, w / 9 - 0.011, 2.97, 0.174,
    i % 2 ? 0xbc885e : 0x9e6e47, 0, 0, 1.44);
  for (const y of [0.22, 1.12, 2.73]) {
    f.box('iron', 0, y, 0, w, 0.142, 0.189);
    for (let i = 0; i < 9; i++) {
      const dx = w * ((i + 0.5) / 9 - 0.5);
      f.rod('brass', [dx, y, -0.11], [dx, y, 0.11], 0.023, gold);
    }
  }
  for (const side of [-1, 1]) {
    f.box('timber', side * (w / 2 - 0.068), 1.49, 0, 0.118, 2.98, 0.19, oak);
    f.rod('brass', [w / 2 - 0.22, 1.12, 0], [w / 2 - 0.22, 1.12, side * 0.207], 0.042, gold);
    f.ring('brass', w / 2 - 0.22, 1.04, side * 0.18, 0.104, 0.019, gold);
    f.ring('iron', 0, 1.97, side * 0.12, 0.41, 0.039, gold);
    f.box('brass', 0, 1.97, side * 0.123, 0.51, 0.51, 0.027, gold, 0.004, Math.PI / 4);
    f.box('iron', 0, 1.97, side * 0.14, 0.451, 0.451, 0.033, gold, 0.002, Math.PI / 4);
    f.rod('brass', [0, 1.97, 0], [0, 1.97, side * 0.17], 0.114, gold);
  }
  b.bake(art.kit, root);
  const ward = new T.Group();
  if (o.lock === 'ward') {
    const band = new T.MeshBasicMaterial({ color: 0xaadfff, transparent: true, blending: T.AdditiveBlending });
    for (const r of [0.29, 0.42, 0.52]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.004, 5, 64), band);
      ward.add(ring);
    }
    for (let i = 0; i < 12; i++) {
      const t = i * Math.PI / 6;
      const rune = new T.Mesh(new T.OctahedronGeometry(i % 3 === 0 ? 0.039 : 0.02), band);
      rune.position.set(0.47 * Math.sin(t), 0.47 * Math.cos(t), 0);
      ward.add(rune);
    }
    ward.position.set(w / 2, 1.97, o.side && o.x > 0 ? -0.182 : 0.182);
    root.add(ward);
  }
  return {
    root,
    update(leaf: Leaf, t: number) {
      root.rotation.y = swing(o, leaf.open);
      ward.visible = !leaf.released;
      ward.rotation.z = t * 0.24;
    }
  };
}
