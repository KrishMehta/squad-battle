import * as T from 'three';

import { Batch, random } from '../scene/kit';
import { Atelier, Frame, gold, oak, walnut } from './craft';
import type { Hardware } from './hand-props';
import { sheet, stamp } from './paper';
import { floors } from './shutters';

const levels = [-0.114, 0.046, 0.206];
const wings = [-0.24, 0, 0.24];
const home = 0.431;
const width = 1.272, height = 0.572, centre = 0.074;
const bronze = 0xce8e42;

function engraving() {
  const c = sheet(1272, 572), rand = random(293);
  const x = (p: number) => 1000 * (p + width / 2);
  const y = (p: number) => 1000 * (centre + height / 2 - p);
  const brass = c.createLinearGradient(0, 0, 224, 573);
  for (const [offset, colour] of [[0, '#806442'], [0.16, '#bea278'], [0.5, '#9a7649'],
    [0.71, '#cfad70'], [1, '#664728']] as const) brass.addColorStop(offset, colour);
  c.fillStyle = '#27292b';
  c.fillRect(0, 0, 1272, 572);
  c.strokeStyle = brass;
  for (const inset of [5, 14, 18]) {
    c.lineWidth = inset === 14 ? 3 : 1;
    c.strokeRect(inset, inset, 1272 - 2 * inset, 572 - 2 * inset);
  }
  stamp(c, x(-0.465), 61, 108, '#e7c583');
  c.fillStyle = '#ffe2aa';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 34px "Cinzel Variable", Georgia';
  for (const [i, name] of ['WEST', 'CENTRE', 'EAST'].entries()) c.fillText(name, x(wings[i]), 53);
  for (const [i, name] of floors.entries()) {
    const v = y(levels[i]);
    c.fillStyle = brass;
    c.fillRect(37, v - 34, 259, 68);
    c.lineWidth = 2;
    c.strokeStyle = '#52331c';
    c.strokeRect(43, v - 28, 247, 56);
    c.font = 'bold 30px "Cinzel Variable", Georgia';
    c.fillStyle = '#29190e';
    c.fillText(name.toUpperCase(), 166, v + 1, 226);
    c.strokeStyle = brass;
    for (const u of wings) {
      c.beginPath();
      c.arc(x(u), v, 61, 0, 2 * Math.PI);
      c.stroke();
      for (let k = 0; k < 32; k++) {
        const a = k * Math.PI / 16, dx = Math.cos(a), dy = Math.sin(a);
        const l = k % 4 ? 66 : 70;
        c.beginPath();
        c.moveTo(x(u) + dx * 62, v + dy * 62);
        c.lineTo(x(u) + dx * l, v + dy * l);
        c.stroke();
      }
    }
  }
  for (let i = 0; i < 36000; i++) {
    c.fillStyle = rand() > 0.54 ? '#edc87f20' : '#170f0e31';
    c.fillRect(rand() * 1272, rand() * 572, 2 + rand() * 4, rand() * 2);
  }
  return c;
}

function casework(root: T.Group, art: Atelier, hardware: Hardware) {
  const b = new Batch(), f = new Frame(b, 0, 0, 0);
  // Feet sit on the existing table, 26.5 cm below the interaction point.
  art.shadow(root, [0, -0.26, -0.24], 2.08, 1.22);
  const spill = art.print('Patrol lamp reflection', () => {
    const c = sheet(256, 128);
    for (const x of [86, 128, 170]) {
      const g = c.createRadialGradient(x, 31, 9, x, 31, 74);
      g.addColorStop(0, '#ff8d36a8');
      g.addColorStop(0.58, '#ee872c49');
      g.addColorStop(1, '#cb581700');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 128);
    }
    return c;
  });
  spill.transparent = true;
  spill.blending = T.AdditiveBlending;
  spill.depthWrite = false;
  spill.emissiveIntensity = 0.13;
  art.panel(root, spill, [0, -0.256, 0.28], 1.47, 0.748, 0, -Math.PI / 2);
  f.box('timber', 0, -0.22, -0.253, 1.444, 0.064, 0.76, walnut, 0.013);
  f.box('brass', 0, -0.197, -0.253, 1.436, 0.012, 0.756, bronze);
  f.box('timber', 0, 0.049, -0.394, 1.309, 0.494, 0.431, walnut, 0.014);
  f.box('timber', 0, 0.301, -0.398, 1.346, 0.06, 0.445, oak, 0.008);
  for (const k of [-1, 1]) {
    for (const z of [0.038, -0.527]) {
      f.rod('brass', [k * 0.636, -0.265, z], [k * 0.636, -0.244, z], 0.043, gold, 12);
    }
    f.box('brass', k * 0.602, 0.067, -0.398, 0.045, 0.536, 0.461, bronze);
    for (const y of [-0.11, 0.042, 0.21]) {
      f.rod('brass', [0.602 * k, y, -0.623], [0.602 * k, y, -0.641], 0.014, gold, 9);
    }
    f.box('iron', k * 0.309, 0.078, -0.614, 0.368, 0.218, 0.017, 0x684939);
    for (let n = 0; n < 6; n++) {
      f.box('dark', k * 0.309, n * 0.029 + 0.005, -0.624, 0.29, 0.014, 0.008);
    }
    for (const y of [-0.018, 0.175]) f.box('brass', k * 0.309, y, -0.628, 0.368, 0.011, 0.014, bronze);
    f.rod('brass', [k * 0.662, 0.07, -0.505], [k * 0.723, 0.07, -0.505], 0.025, gold, 12);
    f.rod('brass', [k * 0.662, 0.07, -0.219], [k * 0.723, 0.07, -0.219], 0.025, gold, 12);
    f.rod('brass', [k * 0.723, 0.07, -0.524], [k * 0.723, 0.07, -0.201], 0.021, gold, 12);
    f.rod('brass', [k * 0.203, 0.33, -0.377], [k * 0.203, 0.414, -0.377], 0.024, gold, 12);
  }
  f.box('brass', 0, 0.243, -0.621, 0.099, 0.18, 0.018, bronze);
  f.rod('brass', [-0.064, 0.274, -0.627], [0.064, 0.274, -0.627], 0.022, gold, 12);
  f.rod('iron', [0, 0.198, -0.638], [0, 0.198, -0.617], 0.019);
  f.rod('brass', [-0.237, 0.414, -0.377], [0.237, 0.414, -0.377], 0.023, gold, 12);
  f.rod('timber', [-0.165, 0.414, -0.377], [0.165, 0.414, -0.377], 0.032, walnut, 16);
  hardware.bake(b, root);
  return spill;
}

function shutter(hardware: Hardware, art: Atelier) {
  const root = new T.Group();
  const b = new Batch(), f = new Frame(b, 0, 0, 0);
  f.box('iron', 0, 0, 0, 0.137, 0.119, 0.018, 0x665952, 0.006);
  for (const side of [-1, 1]) {
    f.rod('brass', [0.066, 0.036 * side, 0], [0.066, 0.073 * side, 0], 0.01, gold, 10);
    f.box('brass', 0, 0.064 * side, -0.003, 0.132, 0.015, 0.026, bronze);
    f.rod('brass', [0.045 * side, 0.037, 0.01], [0.045 * side, 0.037, 0.037], 0.009, gold, 8);
  }
  f.rod('brass', [-0.057, 0.037, 0.037], [0.057, 0.037, 0.037], 0.01, gold, 10);
  for (const dy of [-0.049, 0.049]) f.box('iron', 0, dy, 0.011, 0.109, 0.006, 0.007, 0x393031);
  hardware.bake(b, root);
  const emblem = art.print('Shutter seal', () => {
    const c = sheet(176, 106);
    c.fillStyle = '#132236';
    c.fillRect(0, 0, 176, 106);
    stamp(c, 88, 54, 143, '#a2e4ff');
    return c;
  });
  emblem.emissive.set(0xbde8ff);
  emblem.emissiveIntensity = 1.17;
  const mark = art.panel(root, emblem, [0, -0.011, 0.01], 0.105, 0.064);
  return { root, mark };
}

export function shutterBox(root: T.Group, art: Atelier, hardware: Hardware) {
  const spill = casework(root, art, hardware);
  const face = new T.Group();
  face.rotation.x = -0.294;
  root.add(face);
  const b = new Batch(), f = new Frame(b, 0, 0, 0);
  f.box('timber', 0, 0.09, -0.125, 1.357, 0.612, 0.147, oak, 0.014);
  f.box('brass', 0, centre, -0.053, width + 0.028, height + 0.028, 0.041, gold, 0.008);
  const plate = art.print('Keeper’s plate', engraving);
  plate.emissiveIntensity = 0.63;
  art.panel(face, plate, [0, centre, -0.031], width, height);
  for (const k of [-1, 1]) for (const y of [-0.181, 0.332]) {
    f.rod('brass', [0.598 * k, y, -0.034], [0.598 * k, y, -0.022], 0.013, gold, 10);
    f.box('iron', 0.598 * k, y, -0.021, 0.019, 0.003, 0.003, 0x221e15, 0, 0.64 * k);
  }
  const sliders = levels.map((y, i) => {
    for (const dy of [-0.069, 0.069]) {
      f.rod('brass', [-0.317, y + dy, 0.017], [0.516, y + dy, 0.017], 0.007, gold, 8);
      for (const x of [-0.323, 0.52]) f.box('brass', x, y + dy, -0.003, 0.019, 0.02, 0.062, bronze);
    }
    for (const x of wings) {
      f.rod('brass', [x, y, -0.031], [x, y, 0.006], 0.054, bronze, 18, 0.87);
      f.ring('brass', x, y, 0.002, 0.045, 0.008, gold);
      f.rod('ember', [x, y, 0.005], [x, y, 0.012], 0.039, gold, 18, 0.87);
      for (const dx of [-0.013, 0.013]) f.box('iron', x + dx, y, 0.014, 0.005, 0.08, 0.006);
    }
    const carriage = new T.Group(), hinge = new T.Group();
    const slide = shutter(hardware, art);
    carriage.name = 'Shutter ' + i;
    carriage.position.set(home, y, 0.031);
    hinge.position.x = 0.066;
    slide.root.position.x = -hinge.position.x;
    face.add(carriage);
    carriage.add(hinge);
    hinge.add(slide.root);
    return { carriage, hinge, mark: slide.mark };
  });
  const blue = art.print('Keeper’s telltale', () => {
    const c = sheet(32, 32);
    c.fillStyle = '#51cfff';
    c.fillRect(0, 0, 32, 32);
    return c;
  });
  blue.emissive.set(0x80dfff);
  const lamp = new T.Mesh(new T.SphereGeometry(0.029, 16, 10), blue);
  lamp.position.set(home, 0.305, -0.024);
  face.add(lamp);
  f.ring('brass', home, 0.305, -0.016, 0.031, 0.007, gold);
  f.rod('brass', [0.558, 0.289, -0.029], [0.558, 0.289, -0.016], 0.041, gold, 16);
  f.rod('dark', [0.558, 0.295, -0.018], [0.558, 0.295, -0.01], 0.013, 0x24201f, 9);
  f.box('dark', 0.558, 0.281, -0.014, 0.013, 0.029, 0.011);
  const arm = new T.Group();
  arm.position.set(0.563, 0.047, -0.012);
  face.add(arm);
  const lever = new Frame(new Batch(), 0, 0, 0);
  lever.rod('brass', [0, 0, 0], [0, 0, 0.172], 0.014, gold, 12);
  lever.rod('timber', [-0.05, 0, 0.172], [0.052, 0, 0.172], 0.029, 0xca533a, 14);
  for (const k of [-1, 1]) lever.rod('brass', [0.045 * k, 0, 0.172], [0.057 * k, 0, 0.172], 0.031, bronze, 12);
  hardware.bake(lever.b, arm);
  f.box('iron', 0.563, 0.046, -0.022, 0.047, 0.349, 0.026);
  f.rod('brass', [0.533, 0.046, -0.007], [0.594, 0.046, -0.007], 0.037, gold, 14);
  hardware.bake(b, face);

  arm.rotation.x = -0.84;
  blue.emissiveIntensity = 0.38;
  return {
    update(rows: number[], active: boolean, dt = 1 / 60) {
      const step = 1 - Math.exp(-19 * dt);
      let visible = 9;
      for (let i = 0; i < sliders.length; i++) {
        const { carriage, hinge, mark } = sliders[i];
        mark.visible = rows[i] >= 0;
        // Park the selected hood open until the keeper releases the spring.
        if (active && rows[i] >= 0) visible--;
        const swing = rows[i] >= 0 && !active ? 1.46 : 0;
        hinge.rotation.y += (swing - hinge.rotation.y) * step;
        carriage.position.x += ((wings[rows[i]] ?? home) - carriage.position.x) * step;
      }
      spill.opacity += (visible / 9 - spill.opacity) * step;
      arm.rotation.x += ((active ? 0.84 : -0.84) - arm.rotation.x) * step;
      blue.emissiveIntensity += ((active ? 1.83 : 0.38) - blue.emissiveIntensity) * step;
    }
  };
}
