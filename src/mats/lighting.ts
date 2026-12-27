import * as T from 'three';

import { HEAD_SHADOW_LAYER } from '../eyes';
import { random } from '../scene/kit';
import type { Engine } from '../contracts';

export function lightGym(scene: T.Scene, engine: Engine) {
  scene.background = new T.Color(0x232026);
  scene.environment = engine.stage.scene.environment;
  scene.environmentIntensity = 0.28;
  scene.fog = new T.FogExp2(0x756e65, 0.029);

  const sky = new T.HemisphereLight(0xd1def5, 0xc8976e, 1.27);
  const sun = new T.DirectionalLight(0xffdfac, 4.76);
  const bounce = new T.DirectionalLight(0xcadffb, 1.08);
  bounce.position.set(0.71, 0.31, 0.5);
  sun.position.set(-34, 12.67, -7.98);
  sun.castShadow = true;
  sun.shadow.camera.layers.enable(HEAD_SHADOW_LAYER);
  Object.assign(sun.shadow.camera, { left: -8.6, right: 8.6, top: 6.1, bottom: -5.3, near: 9, far: 60 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 2;
  scene.add(sky, sun, sun.target, bounce);

  const rng = random(45523);
  const n = engine.prefs.quality === 0 ? 330 : 800;
  const dust = new T.BufferGeometry();
  const p = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = rng() * 24 - 12, z = rng() * 18 - 9, y = rng() * 6;
    p.set([x, y, z], i * 3);
    const light = (Math.abs(Math.sin(Math.PI * (z - (15 + x) * 0.235) / 6)) > 0.65 ? 0.9 : 0.16) * rng();
    colors.set([light, light * 0.82, light * 0.58], i * 3);
  }
  dust.setAttribute('position', new T.BufferAttribute(p, 3));
  dust.setAttribute('color', new T.BufferAttribute(colors, 3));
  const material = new T.PointsMaterial({
    transparent: true, vertexColors: true, opacity: 0.73, depthWrite: false, size: 0.013,
    blending: T.AdditiveBlending
  });
  const motes = new T.Points(dust, material);
  scene.add(motes);
  return {
    update(t: number) {
      const side = [1024, 1536, 2048, 3072][engine.prefs.quality];
      if (sun.shadow.mapSize.x !== side) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(side, side);
      }
      motes.position.set(0.27 * Math.sin(t * 0.44), 0.19 * Math.sin(0.64 * t), 0.2 * Math.cos(0.33 * t));
    },
    dispose() {
      dust.dispose();
      material.dispose();
      sun.shadow.dispose();
    }
  };
}

