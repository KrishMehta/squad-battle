import * as T from 'three';

import { Batch, type Kit } from '../scene/kit';
import { Frame, gold } from './craft';

const sides = [-1, 1];
const bronze = 0xb1753f;
const iron = 0xb8c5d1;

function key(f: Frame) {
  f.ring('brass', -0.087, 0.014, 0, 0.043, 0.007, gold, true);
  f.ring('brass', -0.087, 0.014, 0, 0.033, 0.002, bronze, true);
  for (const side of sides) {
    f.ring('brass', -0.084, 0.014, side * 0.044, 0.012, 0.004, gold, true);
    f.rod('brass', [-0.046, 0.014, side * 0.014], [-0.031, 0.014, 0], 0.004, gold);
  }
  f.rod('brass', [-0.047, 0.014, 0], [0.136, 0.014, 0], 0.009, gold, 14);
  for (const x of [-0.039, -0.03, -0.024, 0.066, 0.074]) {
    f.rod('brass', [x, 0.014, 0], [x + 0.004, 0.014, 0], 0.014, bronze, 16);
  }
  for (const [i, h] of [0.046, 0.025, 0.036].entries()) {
    f.box('brass', 0.089 + i * 0.019, 0.014, h / 2, 0.012, 0.012, h, gold, 0.002);
  }
  f.box('brass', 0.107, 0.014, 0.012, 0.051, 0.012, 0.007, gold, 0.0015);
  // The loop around the bow keeps the key from rattling on a belt.
  for (let i = 0; i < 3; i++) {
    f.b.hoop('rope', [-0.128 + i * 0.001, 0.014, 0.006 * (i - 1)], 0.01, 0.0029, [0, 0, 0], 14, 5, 0xbd8758);
  }
}

function clasp(f: Frame) {
  for (const s of sides) {
    f.box('iron', 0, 0.019, s * 0.063, 0.171, 0.026, 0.014, iron, 0.006);
    f.rod('brass', [s * 0.083, 0.019, -0.065], [s * 0.083, 0.019, 0.065], 0.013, gold, 14);
    for (const z of [-0.063, 0.063]) {
      f.rod('brass', [s * 0.083, 0.005, z], [s * 0.083, 0.034, z], 0.016, bronze, 14);
      f.rod('iron', [s * 0.083, 0.034, z], [s * 0.083, 0.038, z], 0.007, iron);
    }
  }
  f.box('paint', -0.055, 0.016, 0, 0.084, 0.026, 0.087, 0x542f1e, 0.008);
  for (let i = 0; i < 7; i++) for (const side of sides) {
    f.box('brass', -0.086 + 0.011 * i, 0.03, side * 0.036, 0.006, 0.002, 0.0015, gold);
  }
  f.box('iron', -0.017, 0.018, 0, 0.027, 0.035, 0.125, iron, 0.009);
  f.box('brass', 0.026, 0.024, 0, 0.101, 0.02, 0.028, gold, 0.006);
  f.rod('brass', [-0.017, 0.038, 0], [-0.017, 0.046, 0], 0.019, gold, 20);
  f.box('paint', -0.017, 0.047, 0, 0.015, 0.004, 0.015, 0xab2921, 0.002);
}

function seal(f: Frame) {
  const wax = 0xb92d27;
  f.rod('paint', [0, 0, 0], [0, 0.019, 0], 0.075, wax, 39);
  f.ring('paint', 0, 0.018, 0, 0.068, 0.011, wax, true);
  f.ring('brass', 0, 0.019, 0, 0.049, 0.0019, gold, true);
  f.ring('paint', 0, 0.021, 0, 0.043, 0.0024, 0x83161b, true);
  for (let i = 0; i < 25; i++) {
    const a = i * Math.PI * 2 / 25, x = Math.sin(a), z = Math.cos(a);
    f.rod('paint', [x * 0.066, 0.001, z * 0.066], [x * 0.068, 0.018, z * 0.068],
      0.012 + 0.005 * Math.sin(13 * a + 2), wax, 9);
    if (i % 2) f.rod('brass', [x * 0.055, 0.019, z * 0.055], [x * 0.055, 0.023, z * 0.055], 0.002, gold);
  }
  for (const side of sides) {
    for (let i = 0; i < 3; i++) {
      f.rod('brass', [0, 0.021, 0.022 - i * 0.012], [side * (0.027 + i * 0.004), 0.021, -0.005 - i * 0.01],
        0.004, gold, 6, 0.32);
    }
  }
}

export class Hardware {
  private readonly kit: Kit;

  constructor(source: Kit) {
    const brass = source.mat.brass.clone(), steel = source.mat.iron.clone(), paint = source.mat.paint.clone();
    for (const m of [brass, steel]) {
      m.normalScale.setScalar(0.26);
      m.metalness = 0.54;
      m.roughness = 0.34;
      m.color.set(0xfff2cf);
      m.emissive.set(m === brass ? 0xf1ad67 : 0xb4c6e1);
      m.emissiveIntensity = 0.085;
    }
    paint.color.set(0xfff4f0);
    paint.emissive.set(0x661910);
    paint.emissiveIntensity = 0.214;
    this.kit = { ...source, mat: { ...source.mat, brass, iron: steel, paint } };
  }

  bake(batch: Batch, root: T.Group) {
    batch.bake(this.kit, root);
  }

  mount(id: string, root: T.Group) {
    const f = new Frame(new Batch(), 0, 0, 0);
    if (id === 'clasp') clasp(f);
    else if (id === 'wax') seal(f);
    else key(f);
    this.bake(f.b, root);
  }

  dispose() {
    const { brass, iron, paint } = this.kit.mat;
    for (const m of [brass, iron, paint]) m.dispose();
  }
}
