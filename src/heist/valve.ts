import * as T from 'three';

import { Batch, random } from '../scene/kit';
import { Frame, gold, pale, walnut, type Atelier } from './craft';
import { steamVent } from './intelligence';
import { candle } from './joinery';
import { stamp, vellum } from './paper';
import { limit } from './space';

export interface Valve {
  age: number;
  frozen: boolean;
}

export function wheelAngle(age: number) {
  // Let the fingers close before the spindle takes up the load.
  return -0.39 + 1.16 * T.MathUtils.smoothstep(age, 0.17, 0.63);
}

export function landingGrate(b: Batch) {
  const f = new Frame(b, steamVent.x, steamVent.y, steamVent.z);
  f.box('iron', 0, -0.031, 0, 1.13, 0.031, 0.47, 0x302b2a);
  for (const side of [-1, 1]) {
    f.box('brass', 0, -0.012, side * 0.228, 1.15, 0.018, 0.038, gold);
    f.box('brass', side * 0.556, -0.012, 0, 0.04, 0.018, 0.45, gold);
  }
  for (let i = -9; i <= 9; i++) f.box('iron', i * 0.056, -0.011, 0, 0.026, 0.014, 0.419, pale);
}

function gauge() {
  const c = vellum(512, 512, 87);
  c.translate(256, 256);
  c.globalCompositeOperation = 'destination-in';
  c.beginPath();
  c.arc(0, 0, 255, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = '#664433';
  for (const r of [246, 236, 125]) {
    c.lineWidth = r === 236 ? 5 : 2;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 31px Georgia';
  for (let i = -24; i <= 24; i++) {
    c.save();
    c.rotate(i * 0.092);
    c.fillStyle = i > 11 ? '#8c1e17' : '#261915';
    if (i % 6 === 0) {
      c.fillRect(-3, -224, 6, 39);
      c.fillText(['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][4 + i / 6], 0, -159);
    } else c.fillRect(-1.5, -224, 3, i % 3 ? 17 : 27);
    c.restore();
  }
  stamp(c, 0, -63, 132, '#5a3724');
  c.fillStyle = '#56321d';
  c.font = 'bold 21px Georgia';
  c.fillText('BASGIATH', 0, 162);
  c.font = '18px Georgia';
  c.fillText('EAST  ·  II', 0, 191);
  return c;
}

function benchTools(f: Frame, art: Atelier, root: T.Group) {
  const tools = new Frame(f.b, ...f.at(-0.858, 0.026, 0.354), -0.38);
  tools.box('iron', -0.223, 0, 0, 0.48, 0.044, 0.061, pale, 0.009);
  tools.box('timber', -0.351, 0, 0, 0.26, 0.049, 0.078, walnut, 0.012);
  for (const x of [-0.451, -0.243]) tools.rod('brass', [x, 0.02, 0], [x, 0.026, 0], 0.009, gold, 8);
  for (const k of [-1, 1]) {
    tools.box('iron', 0.004, 0, 0.031 * k, 0.066, 0.05, 0.093, pale, 0.014);
    tools.box('iron', 0.067, 0, 0.062 * k, 0.102, 0.048, 0.033, pale, 0.007);
  }
  for (const [x, z] of [[-0.52, 0.165], [-0.581, 0.354], [-0.724, 0.115]]) {
    f.rod('brass', [x, 0.002, z], [x, 0.042, z], 0.059, gold, 6);
    f.rod('dark', [x, 0.041, z], [x, 0.043, z], 0.028);
  }
  candle(art, root, f, -0.565, 0, 0.655, 0.485);
  const stand = new Frame(f.b, ...f.at(-0.565, 0, 0.655));
  for (const y of [0.064, 0.092]) stand.ring('brass', 0, y, 0, 0.048, 0.009, gold, true);
}

function mist(root: T.Group, art: Atelier) {
  const n = 128, geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const colour = new T.BufferAttribute(new Float32Array(n * 4), 4);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  const material = new T.PointsMaterial({ map: art.shade.map, size: 0.4, vertexColors: true,
    transparent: true, depthWrite: false, opacity: 0.25 });
  const smoke = new T.Points(geometry, material);
  smoke.name = 'Escaping steam';
  smoke.frustumCulled = false;
  root.add(smoke);
  const rand = random(29);
  const motes = Array.from({ length: n }, (_, i) => ({
    start: 0.23 + i / n * 1.87, life: 0.72 + rand() * 0.57, a: rand() * Math.PI * 2, speed: 0.48 + rand() * 0.89
  }));
  return {
    update(age: number, frozen: boolean, reduced: boolean) {
      smoke.visible = age > 0.22 && age < (frozen ? 1.69 : 3.43);
      if (!smoke.visible) return;
      material.size = frozen ? 0.184 : 0.215;
      material.opacity = (reduced ? 0.033 : 0.102) * (frozen ? 0.55 : 1);
      for (const [i, m] of motes.entries()) {
        const t = limit((age * (frozen ? 1.9 : 1) - m.start) / m.life);
        const swirl = 0.013 + t * (0.144 + t * 0.265);
        const a = m.a + t * 1.75;
        const tank = !frozen && i % 3 === 0;
        const x = tank ? 1.424 : -0.146;
        const y = tank ? 0.665 : 0.13;
        const z = tank ? -0.96 : -0.014;
        const rise = frozen ? 0.16 * t - 0.244 * t * t : m.speed * t;
        position.setXYZ(i, x + swirl * Math.cos(a) - (tank ? 0.26 : 0.78) * t, y + rise,
          z + swirl * Math.sin(a) - 0.159 * t);
        const scatter = Math.min(1, 12 * t) * (1 - t) ** 1.75 * (1 - i / n * 0.51);
        colour.setXYZW(i, frozen ? 0.36 : 0.88, 0.86, 1, scatter);
      }
      position.needsUpdate = colour.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); }
  };
}

function frost(root: T.Group, art: Atelier) {
  const group = new T.Group(), rand = random(617);
  group.name = 'Rime on the valve';
  root.add(group);
  const b = new Batch(), f = new Frame(b, 0, 0.28, 0);
  f.ring('iron', 0, 0.009, 0, 0.22, 0.032, 0x91d7fa, true);
  f.rod('iron', [0, -0.239, 0], [0, 0.034, 0], 0.06, 0xb7dff7, 11, 1.17);
  for (let i = 0; i < 94; i++) {
    const a = rand() * Math.PI * 2, r = 0.204 + rand() * 0.039;
    const offset = rand() * 0.042 - 0.013;
    const t = (i % 7 ? 0.096 : -0.187) * rand() ** 2;
    f.rod('iron', [r * Math.sin(a), offset, r * Math.cos(a)],
      [(r + 0.012) * Math.sin(a), offset + t, (r + 0.015) * Math.cos(a)],
      0.008 + rand() * 0.019, i % 3 ? 0xb2e3ff : 0xf6fcff, 5, 0.1);
  }
  const ice = new T.MeshStandardMaterial({ color: 0xc9eaff, emissive: 0x407ab0,
    roughness: 0.23, vertexColors: true, transparent: true, opacity: 0.8 });
  ice.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');
  };
  for (const piece of b.bake(art.kit, group, false)) piece.material = ice;
  return {
    update(age: number, frozen: boolean) {
      group.visible = frozen;
      if (!frozen) return;
      const cover = T.MathUtils.smoothstep(age, 0, 0.48);
      ice.opacity = cover * 0.78;
      ice.emissiveIntensity = 0.19 + 1.27 * Math.exp(-age * 3);
    },
    dispose() { ice.dispose(); }
  };
}

export function steamValve(root: T.Group, art: Atelier) {
  const wheel = new T.Group(), dial = new T.Group();
  const b = new Batch(), f = new Frame(b, 0, 0, 0);
  wheel.name = 'Valve handwheel';
  dial.name = 'Pressure needle';
  dial.position.set(0.688, 0.451, -0.908);
  root.add(wheel, dial);
  benchTools(new Frame(b, 0, -0.046, -0.72), art, root);
  const face = art.print('pressure', gauge);
  face.alphaTest = 0.53;
  face.emissiveIntensity = 0.15;
  art.panel(root, face, [0.688, 0.451, -0.921], 0.362, 0.362);
  f.rod('iron', [0, 0, 0], [0, 0.28, 0], 0.038, pale, 12);
  f.rod('brass', [0, 0, 0], [0, 0.116, 0], 0.083, gold, 8, 0.67);
  for (const h of [0.052, 0.104, 0.148, 0.171]) f.ring('brass', 0, h, 0, h > 0.13 ? 0.044 : 0.068, 0.01, gold, true);
  f.rod('brass', [0, 0.081, 0], [-0.137, 0.081, 0], 0.029, gold);
  f.rod('brass', [-0.137, 0.053, 0], [-0.137, 0.134, 0], 0.032, gold, 8, 0.68);
  b.bake(art.kit, root);
  f.rod('iron', [0, -0.041, 0], [0, 0.132, 0], 0.016, 0x36221d, 6, 0.13);
  f.rod('brass', [0, 0, 0], [0, 0, 0.012], 0.021, gold, 10);
  b.bake(art.kit, dial, false);
  f.rod('brass', [0, 0.218, 0], [0, 0.301, 0], 0.058, gold, 12);
  f.rod('iron', [0, 0.301, 0], [0, 0.323, 0], 0.041, pale, 6);
  f.ring('brass', 0, 0.28, 0, 0.22, 0.027, gold, true);
  for (let i = 0; i < 5; i++) {
    const a = 2 * Math.PI * i / 5;
    const x = 0.219 * Math.sin(a), z = 0.219 * Math.cos(a);
    f.rod('brass', [0, 0.265, 0], [x, 0.28, z], 0.024, gold, 7, 0.63);
    f.rod('iron', [x, 0.257, z], [x, 0.309, z], 0.029, pale);
  }
  f.rod('brass', [0, 0.29, 0.219], [0, 0.368, 0.219], 0.022, gold);
  f.rod('timber', [0, 0.308, 0.219], [0, 0.376, 0.219], 0.034, 0x983d24, 11, 0.88);
  f.rod('brass', [0, 0.375, 0.219], [0, 0.384, 0.219], 0.024, gold, 9);
  b.bake(art.kit, wheel);
  const cloud = mist(root, art), ice = frost(root, art);
  return {
    update(state: Valve | undefined, reduced: boolean) {
      if (!root.visible) return;
      const { age, frozen } = state ?? { age: 0, frozen: false };
      wheel.rotation.y = wheelAngle(frozen ? 0 : age);
      const progress = Math.max(0, age - (frozen ? 0.03 : 0.31));
      dial.rotation.z = -1.29 + 3.12 * (1 - Math.exp(-progress * 3.44)) +
        (reduced ? 0 : 0.17 * Math.sin(progress * 22) * Math.exp(-progress * 3.2));
      cloud.update(age, frozen, reduced);
      ice.update(age, frozen);
    },
    dispose() { cloud.dispose(); ice.dispose(); }
  };
}
