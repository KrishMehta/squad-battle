import type { Clip } from './clips';
import type { Cue } from './types';

const variants = {
  boots: ['stone0', 'stone1', 'stone2', 'stone3'],
  planks: ['wood0', 'wood1', 'wood2', 'wood3'],
  nails: ['iron0', 'iron1', 'iron2', 'iron3'],
  pebbles: ['gravel0', 'gravel1', 'gravel2', 'gravel3'],
  turf: ['grass0', 'grass1', 'grass2', 'grass3'],
  rugs: ['rug0', 'rug1', 'rug2', 'rug3'],
  mats: ['mat0', 'mat1', 'mat2', 'mat3'],
  coat: ['leather0', 'leather1', 'leather2', 'leather3'],
  rings: ['chain0', 'chain1', 'chain2'],
  timber: ['creak0', 'creak1', 'creak2'],
  breathing: ['breath0', 'breath1', 'breath2'],
  tack: ['strain0', 'strain1', 'strain2', 'strain3'],
  bellow: ['roar0', 'roar1'],
  cloth: ['flag0', 'flag1'],
  hinge: ['hinge0', 'hinge1', 'hinge2'],
  sheet: ['turn0', 'turn1', 'turn2'],
  voices: ['voices0', 'voices1', 'voices2'],
  fist: ['fist0', 'fist1'],
  hold: ['grapple0', 'grapple1'],
  jab: ['jab0', 'jab1', 'jab2']
} as const satisfies Record<string, Clip[]>;

type Sample = Clip | keyof typeof variants;
export type Layer = readonly [sample: Sample, gain: number, speed?: number, delay?: number, pan?: number];

export class Variations {
  private last = new Map<Sample, number>();

  sample(name: Sample): Clip {
    if (!(name in variants)) return name as Clip;
    const list = variants[name as keyof typeof variants];
    const previous = this.last.get(name);
    const n = previous == null
      ? Math.floor(Math.random() * list.length)
      : (previous + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    this.last.set(name, n);
    return list[n];
  }
}

export const cues: Record<Cue, Layer[]> = {
  click: [['click', 0.29, 1.15]],
  back: [['back', 0.26]],
  checkpoint: [['checkpoint', 0.3]],
  victory: [['cloth', 0.38], ['ovation', 0.48, 0.98, 0.34]],
  loss: [['thump', 0.32, 0.68], ['shiver', 0.19, 0.77, 0.08]],
  mount: [['coat', 0.57], ['tack', 0.48, 0.91, 0.38], ['grip', 0.41, 0.94, 1.62], ['tack', 0.5, 1, 2.2]],
  takeoff: [['impact', 0.52, 0.84], ['wing0', 0.75, 0.89, 0, -0.62], ['wing1', 0.72, 0.91, 0.04, 0.62]],
  wing: [['wing0', 0.5, 0.98, 0, -0.63], ['wing1', 0.5, 1.02, 0.019, 0.63]],
  call: [['bellow', 0.74]],
  flag: [['cloth', 0.52]],
  gate: [['cloth', 0.59, 1.12], ['tick', 0.1, 0.75, 0.09]],
  fall: [['intake', 0.59, 0.77], ['rope', 0.41], ['heart', 0.64, 0.74, 0.43]],
  catch: [['rope', 0.68, 0.91], ['thump', 0.68, 0.77, 0.06], ['tack', 0.51, 0.94, 0.07], ['grip', 0.44, 1, 0.47]],
  land: [['impact', 0.7], ['grip', 0.51, 0.82, 0.17], ['tack', 0.38, 0.84, 0.38]],
  horn: [['horn', 0.49, 0.89]],
  strain: [['tack', 0.52], ['grip', 0.43, 0.87, 0.21]],
  punch: [['fist', 0.52, 1.36]],
  hit: [['jab', 1.08], ['coat', 0.36, 1, 0.017], ['thump', 0.31, 1.16, 0.024]],
  block: [['grip', 0.68, 1.13], ['jab', 0.63, 1.35]],
  dodge: [['fist', 0.41, 0.94], ['mats', 0.56, 0.89, 0.092]],
  grapple: [['hold', 0.68], ['coat', 0.44, 0.91, 0.24]],
  throw: [['air', 0.33, 2.12], ['hold', 0.68, 1.12]],
  pin: [['land', 0.96, 0.86], ['hold', 0.63, 0.89, 0.12]],
  escape: [['hold', 0.55, 1.36], ['mats', 0.52, 1, 0.24]],
  bell: [['bell', 0.34, 1.13]],
  cheer: [['cheer', 0.58]],
  gasp: [['gasp', 0.53, 0.91]],
  crowd: [['ovation', 0.62]],
  stone: [['boots', 0.73]],
  wood: [['planks', 0.66]],
  metal: [['nails', 0.56]],
  gravel: [['pebbles', 0.49]],
  grass: [['turf', 0.51]],
  carpet: [['rugs', 0.35]],
  mat: [['mats', 0.45]],
  leather: [['coat', 0.49]],
  armour: [['rings', 0.31], ['coat', 0.28, 0.83, 0.06]],
  breath: [['breathing', 0.3]],
  murmur: [['voices', 0.51]],
  door: [['key', 0.35, 1.23], ['hinge', 0.36, 0.89, 0.16], ['timber', 0.13, 1.1, 0.12]],
  close: [['hinge', 0.23, 1.3], ['door', 0.52, 0.93, 0.27]],
  creak: [['hinge', 0.31, 0.91]],
  lock: [['locked', 0.49]],
  unlock: [['key', 0.49], ['seal', 0.38, 1.16, 0.46]],
  drawer: [['drawer', 0.61]],
  steam: [['scrape1', 0.28, 0.82, 0.153], ['air', 0.66, 1.41, 0.238], ['air', 0.51, 0.89, 0.67], ['seal', 0.21, 1.22, 0.57]],
  paper: [['sheet', 0.46]],
  map: [['roll', 0.42, 1.1, 0, -0.17], ['slide', 0.36, 1.31, 0.44, 0.23], ['fold', 0.23, 1.23, 1.67]],
  stamp: [['stamp', 0.73]],
  signal: [['coat', 0.32, 1.13], ['grip', 0.21, 1.31, 0.098]],
  distract: [['tick', 0.67, 0.9], ['chips1', 0.36, 1.54, 0.073]],
  alert: [['heart', 0.64], ['shiver', 0.24, 0.91]],
  danger: [['heart', 0.52], ['tack', 0.31, 1.14]],
  flame: [['flame', 0.47, 1.21, 0, -0.23], ['fire', 0.12, 1.57, 0.028], ['chime', 0.09, 0.63, 0.08]],
  magic: [['intake', 0.17], ['glass', 0.16, 0.81, 0.24]],
  memory: [['air', 0.29, 1.25, 0, -0.24], ['shiver', 0.21, 1.21, 0.73, 0.2]],
  sight: [['intake', 0.21, 1.34], ['chime', 0.13, 0.72, 0.39]],
  retrieve: [['drop', 0.51, 1.18], ['grip', 0.41, 0.83, 0.59]],
  ice: [['brittle', 0.42, 0.78], ['chips1', 0.21, 1.2], ['glass', 0.19, 1.13, 0.12]],
  bend: [['shear', 0.28, 0.48], ['rings', 0.38, 0.56], ['scrape1', 0.21, 0.64, 0.29]],
  projection: [['voices', 0.32, 1.17], ['air', 0.17, 1.06]],
  ward: [['glass', 0.24, 0.68], ['brittle', 0.28, 1.23, 0.097], ['seal', 0.31, 0.9, 0.84]],
  wind: [['air', 0.42, 0.81], ['rustle', 0.36, 0.82, 0.76, -0.32], ['cloth', 0.45, 0.86, 1.08, 0.27]]
};

export const steps = new Set<Cue>(['stone', 'wood', 'metal', 'gravel', 'grass', 'carpet', 'mat']);
