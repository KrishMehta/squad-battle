import * as T from 'three';

import { Batch, random, type XYZ } from '../scene/kit';

const half = Math.PI * 0.5;

function benches(b: Batch, x: number, z: number, length: number, side: number) {
  const across = !!z;
  const p = (along: number, y: number, out: number): XYZ =>
    across ? [x + along, y, z + out * side] : [x + out * side, y, z + along];
  const extent = (along: number, h: number, d: number): XYZ => across ? [along, h, d] : [d, h, along];
  const steps = Math.round(length / 1.25);
  for (let i = 0; i < 3; i++) {
    const height = 0.407 + 0.34 * i;
    const edge = -0.72 + 0.72 * i;
    for (let j = 0; j < 3; j++) {
      b.box('timber', p(0, height, edge - 0.235 + 0.235 * j), extent(length, 0.082, 0.226), 0.014,
        [0xd5aa7b, 0xc7a17b, 0xdcbd9f][(i + j) % 3], [0, 0, 0], across ? [length * 0.55, 0.63] : [0.63, length * 0.55]);
    }
    for (let j = 0; j <= steps; j++) {
      const along = (j / steps - 0.5) * (length - 0.34);
      b.box('timber', p(along, height * 0.5, edge), extent(0.15, height, 0.23), 0, 0x936d50);
      b.beam('iron', p(along, height - 0.078, edge - 0.35), p(along, height - 0.078, edge + 0.35), 0.095, 0.07, 0);
    }
    b.box('timber', p(0, height - 0.15, edge), extent(length - 0.1, 0.134, 0.12), 0, 0x624a38);
  }
}

function rack(b: Batch, x: number, z: number, end: number) {
  const rng = random(7307 + x + z);
  const at = (i: number, y: number, depth = 0): XYZ => [x + i, y, z - end * depth];
  for (const s of [-1, 1]) {
    b.box('timber', at(2 * s, 1.13), [0.13, 2.26, 0.16], 0.01, 0x977452);
    b.box('timber', at(2 * s, 0.062), [0.26, 0.125, 0.85], 0.012, 0x99704e);
    b.rod('brass', at(2 * s, 2.22), at(2 * s, 2.34), 0.091, 8);
  }
  for (const h of [0.22, 1.62, 1.89]) {
    b.beam('timber', at(-2, h, -0.055), at(2, h, -0.055), 0.18, 0.12, 0.013, 0xb18b62);
  }
  for (let i = -5; i <= 5; i++) {
    const xx = i * 0.338;
    const tilt = (rng() - 0.5) * 0.111;
    const up = 0.973 + rng() * 0.285;
    const atBlade = (y: number, lateral = 0): XYZ => at(xx + lateral + tilt * (y - 1), y, 0.219 - y * 0.051);
    b.rod('iron', at(xx, 1.63), at(xx, 1.63, 0.2), 0.023, 8);
    if (i % 3 === 0) {
      b.rod('timber', atBlade(0.24), atBlade(2.14), 0.033, 8, 0xe0bd8a);
      b.rod('brass', atBlade(2.09), atBlade(2.24), 0.042, 8);
      b.rod('forge', atBlade(2.24), atBlade(2.58), 0.055, 6, 0xffffff, 0.012);
    } else {
      const cross = 0.71 + up;
      b.rod('brass', atBlade(cross), atBlade(cross + 0.08), 0.038, 8);
      b.rod('rope', atBlade(cross + 0.08), atBlade(cross + 0.291), 0.031, 8, 0x653d29);
      b.rod('brass', atBlade(cross + 0.29), atBlade(cross + 0.36), 0.052, 8);
      b.rod('brass', atBlade(cross, -0.151), atBlade(cross, 0.151), 0.029, 8);
      b.rod('forge', atBlade(0.21), atBlade(cross), 0.032, 4, 0xffffff, 1.66);
    }
  }
}

function pell(b: Batch, x: number, z: number) {
  b.box('timber', [x, 0.064, z], [1.6, 0.127, 0.19], 0.02, 0xb78b63);
  b.box('timber', [x, 0.064, z], [0.22, 0.127, 1.03], 0.02, 0xa4764f);
  b.rod('timber', [x, 0.08, z], [x, 1.87, z], 0.095, 10);
  b.rod('timber', [x - 0.794, 1.352, z], [x + 0.794, 1.352, z], 0.085, 10);
  b.rod('rope', [x, 0.769, z], [x, 1.459, z], 0.175, 14, 0xbc824f, 1.34);
  for (let i = 0; i < 10; i++) {
    b.hoop('rope', [x, 0.82 + i * 0.064, z], 0.166 + 0.0056 * i, 0.028, [half, 0, 0], 14, 5,
      [0xccaf75, 0xbe9359, 0x9b753c][i % 3]);
  }
  for (const s of [-1, 1]) {
    b.rod('rope', [x + 0.3 * s, 1.35, z], [x + 0.65 * s, 1.35, z], 0.116, 10, 0xcc975b);
    b.rod('iron', [x + 0.645 * s, 1.35, z], [x + 0.684 * s, 1.35, z], 0.12, 10);
  }
  const bag = new T.SphereGeometry(1, 14, 8);
  b.put(bag, 'rope', [x, 1.665, z], [0.152, 0.184, 0.132], [0, 0, 0], 0xd1ad79);
  bag.dispose();
  b.hoop('iron', [x, 1.511, z], 0.12, 0.033, [half, 0, 0]);
}

function heavyBag(b: Batch, x: number, z: number) {
  b.rod('rope', [x, 0.39, z], [x, 1.85, z], 0.296, 20, 0x976045);
  for (const y of [0.453, 1.669, 1.764]) b.hoop('iron', [x, y, z], 0.294, 0.018, [half, 0, 0], 18);
  for (let i = 0; i < 4; i++) {
    const px = x + 0.286 * Math.cos(i * half), pz = z + 0.286 * Math.sin(i * half);
    b.rod('rope', [px, 1.8, pz], [x, 2.38, z], 0.018, 7);
  }
  b.hoop('brass', [x, 2.42, z], 0.07, 0.022);
  b.rod('rope', [x, 2.47, z], [x, 8.8, z], 0.022, 7);
  b.beam('timber', [x, 8.8, z - 3.6], [x, 8.8, z + 3.6], 0.134, 0.17, 0, 0x977856);
}

export function equipment(b: Batch) {
  for (const side of [-1, 1]) {
    benches(b, 9.55 * side, 0, 12, side);
    for (const end of [-1, 1]) {
      benches(b, 7.25 * side, 8.47 * end, 6.75, end);
      rack(b, 7.25 * side, 11.2 * end, end);
      pell(b, 12.8 * side, 7.4 * end);
      heavyBag(b, 12.8 * side, 2.4 * end);
    }
  }
}

