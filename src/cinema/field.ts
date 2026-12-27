import * as T from 'three';

import { vegetation } from '../scene/cliff';
import { landing } from '../scene/field';
import type { Mount } from '../scene/flock';
import { Batch, random } from '../scene/kit';
import type { Stage } from '../scene/stage';
import { ease } from '../sim/course';

// The second mount waits on sloping grass. Sample the actual triangles
// once, then keep each paw at its contact through the breathing cycle.
export class Field {
  private position = { x: -34, y: 0, z: -68, yaw: 2.78, pitch: -0.039, roll: 0.043 };
  private feet = Array.from({ length: 4 }, () => new T.Vector3());
  private shadow: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private brazier = new T.PointLight(0xffad68, 0, 23, 1.73);
  private lawn: T.Mesh;
  private bank = new T.Group();

  constructor(private stage: Stage) {
    this.lawn = stage.course.root.getObjectByName('The presentation field') as T.Mesh;
    const { x, z } = this.position;
    const material = new T.ShaderMaterial({
      uniforms: { centre: { value: new T.Vector2(x, z) }, feet: { value: this.feet } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
      vertexShader: /* glsl */ `
        varying vec2 at;
        void main() {
          at = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 at;
        uniform vec2 centre;
        uniform vec3 feet[4];
        void main() {
          vec2 d = (at - centre) * vec2(.27, .19);
          float cover = .62 * exp(-dot(d, d));
          for (int i = 0; i < 4; i++) {
            vec2 p = (at - feet[i].xz) * vec2(1.7, 1.24);
            cover += .51 * exp(-dot(p, p));
          }
          gl_FragColor = vec4(.004, .007, .013, min(.91, cover));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.shadow = new T.Mesh(this.lawn.geometry, material);
    this.shadow.name = 'Shadow on the western shoulder';
    this.brazier.position.set(landing.x - 8, landing.y + 2.1, landing.z + 7.1);
  }

  private height(x: number, z: number) {
    const cast = new T.Raycaster(new T.Vector3(x, 85, z), new T.Vector3(0, -1, 0));
    return cast.intersectObject(this.lawn, false)[0].point.y;
  }

  // Break up the straight seam where the distant ridge intersects the
  // field. Only the wide shot looks this far up the western slope.
  private scree() {
    const batch = new Batch(), rand = random(301);
    const { kit } = this.stage;
    for (let i = 0; i < 30; i++) {
      const u = i / 29;
      const x = -49 - 2.35 * ease(u / 0.44) + 16 * ease((u - 0.49) / 0.48) + 2.7 * (rand() - 0.5);
      const z = -61 - 21 * ease(u / 0.64) + 2.7 * (rand() - 0.5);
      const y = this.height(x, z);
      const size = 2.3 + 4.6 * rand() ** 2;
      batch.put(kit.scans.boulder, 'boulder', [x, y - size * 0.1, z],
        [size * 1.26, size, size * 1.47], [rand() * 0.4, rand() * 2 * Math.PI, 0.18], 0x968875);
      vegetation(kit, batch, [x + 0.9, this.height(x + 0.9, z + 1) - 0.12, z + 1], 1.1 + 1.35 * rand(), rand, 20);
    }
    for (let i = 0; i < 54; i++) {
      const x = -46 + 17 * rand(), z = -75 + 16 * rand();
      if (Math.hypot(x - this.position.x, z - this.position.z) < 4.7) continue;
      const size = 0.34 + 0.79 * rand();
      vegetation(kit, batch, [x, this.height(x, z) - 0.055, z], size, rand, 14);
    }
    batch.put(kit.scans.outcrop, 'outcrop', [-50.5, this.height(-50.5, -69.1) - 0.6, -69.1],
      [5.8, 5.1, 9.5], [0.03, 0.38, 0.2], 0x9e8f80);
    batch.bake(kit, this.bank, false, true);
  }

  place(mount: Mount) {
    if (!this.bank.children.length) this.scree();
    this.stage.scene.add(this.shadow, this.brazier, this.bank);
    const p = this.position;
    p.y = this.height(p.x, p.z) + 3.38 * mount.scale;
    mount.place(p);
    const { limbs, group } = mount.beast;
    for (const [i, { foot }] of limbs.entries()) {
      const point = this.feet[i].fromArray(foot);
      group.localToWorld(point);
      point.y = this.height(point.x, point.z) + (foot[1] - 0.025) * mount.scale;
    }
    this.shadow.material.uniformsNeedUpdate = true;
  }

  pose(mount: Mount, t: number, dt: number) {
    this.brazier.intensity = 52 + 4 * Math.sin(t * 7.3) + 2 * Math.cos(t * 19.7);
    mount.root.visible = true;
    mount.pose(dt, this.position, t, t * 1.78, 0.041, {
      mount: 1, fly: 0, impact: 0, watch: 0.3 * Math.sin(t * 0.74)
    });
    const { limbs, bones } = mount.beast;
    for (const [i, { wrist, paw }] of limbs.entries()) {
      bones[wrist].worldToLocal(bones[paw].position.copy(this.feet[i]));
    }
  }

  hide() {
    this.bank.removeFromParent();
    this.brazier.removeFromParent();
    this.shadow.removeFromParent();
  }

  dispose() {
    this.hide();
    for (const mesh of this.bank.children) if (mesh instanceof T.Mesh) mesh.geometry.dispose();
    this.brazier.dispose();
    this.shadow.material.dispose();
  }
}
