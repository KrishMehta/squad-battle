import * as T from 'three';

import type { RiderPose } from '../../rider';
import type { Batch } from '../../scene/kit';
import { angle, heading, limit } from '../space';
import type { Operation } from '../state';
import type { Actor, Contacts, Identity, View } from './actor';
import { focus } from './gestures';
import { shell, type Wardrobe } from './livery';

const gold = 0xf6c781;
const red = 0x9e271f;
const parchment = 0xf5dcaf;
const sides = [-1, 1];
const mount = { x: 35.6, y: 0, z: 77.65 };
const lectern = { x: 34, y: 1.3, z: 75.54 };
const judges = [
  { x: 32.4, y: 0, z: 81.14 }, { x: 34, y: 0, z: 80.78 }, { x: 35.6, y: 0, z: 81.14 }
];

export const leaders: Identity[] = [
  { name: 'War College officer', model: 1, style: 'officer', portrait: 4, height: 0.974 },
  { name: 'Commandant', model: 5, style: 'herald', portrait: 6, height: 1.061, detailed: true },
  { name: 'Wing instructor', model: 3, style: 'veteran', portrait: 5, height: 1.024 }
];

export const rivals: Identity[] = [
  { name: 'First presentation', model: 1, portrait: 7, style: 'copper' },
  { name: 'Second presentation', model: 4, portrait: 8, style: 'grey', height: 1.023 },
  { name: 'Third presentation', model: 6, portrait: 2, style: 'indigo', height: 0.979 },
  { name: 'Fourth presentation', model: 7, portrait: 3, style: 'teal', height: 1.011 }
];

function buckles(b: Batch) {
  for (const s of sides) {
    const x = 0.148 * s;
    b.box('paint', [x, -0.079, 0], [0.075, 0.25, 0.014], 0.006, 0x563425);
    for (const k of sides) {
      b.rod('brass', [x + k * 0.055, 0.059, -0.009], [x + k * 0.055, -0.059, -0.009], 0.008, 8, gold);
      b.rod('brass', [x - 0.055, k * 0.059, -0.009], [x + 0.055, k * 0.059, -0.009], 0.008, 8, gold);
    }
    b.rod('brass', [x, 0.059, -0.016], [x - 0.019, -0.031, -0.016], 0.006, 8, gold);
    for (let i = 0; i < 4; i++) {
      b.rod('brass', [x, -0.09 - i * 0.028, -0.013], [x, -0.09 - i * 0.028, -0.006], 0.004, 7, gold);
    }
  }
}

function jacket(b: Batch) {
  const blue = 0x343b50, leather = 0x181620, trim = 0x94583f;
  // The lining is visible along the collar. Taper the folded hide through
  // the waist and let the hanging sleeves fall a little below the hem.
  shell(b, 'paint', blue, [
    [-0.448, 0.19, 0.07], [-0.428, 0.188, 0.066], [-0.34, 0.171, 0.062],
    [-0.221, 0.179, 0.073], [-0.105, 0.203, 0.081], [-0.033, 0.216, 0.069],
    [0.008, 0.196, 0.06], [0.032, 0.117, 0.047], [0.034, 0.081, 0.036]
  ], Math.PI, (p, a, i) => {
    p[1] += 0.006 * Math.cos(4 * a);
    p[2] += (0.006 + (8 - i) * 0.0012) * Math.sin(6 * a + 0.07 * i);
  });
  shell(b, 'paint', leather, [[-0.4, 0.19, 0.08], [-0.346, 0.184, 0.077]]);
  shell(b, 'paint', leather, [
    [0.027, 0.1, 0.053], [0.079, 0.087, 0.042], [0.079, 0.077, 0.028]
  ]);
  shell(b, 'paint', red, [[0.062, 0.072, 0.024], [0.079, 0.078, 0.031]]);
  for (const s of sides) {
    shell(b, 'paint', blue, [
      [-0.477, 0.042, 0.039], [-0.319, 0.051, 0.043], [-0.257, 0.049, 0.052],
      [-0.237, 0.054, 0.048], [-0.112, 0.071, 0.06], [-0.041, 0.07, 0.058],
      [0.013, 0.055, 0.038], [0.019, 0.017, 0.016]
    ], Math.PI, (p, a) => {
      p[0] += s * (0.214 - p[1] * 0.128);
      p[2] += Math.sin(4 * a + 5 * p[1]) * 0.007;
    }, 22);
    b.rod('paint', [s * 0.265, -0.411, 0], [s * 0.276, -0.488, 0], 0.055, 16, leather, 0.89);
    b.rod('paint', [s * 0.268, -0.423, 0], [s * 0.269, -0.434, 0], 0.057, 16, trim);
    b.beam('paint', [s * 0.089, 0.049, -0.052], [s * 0.019, -0.125, -0.088], 0.044, 0.014, 0.002, leather);
    b.rod('brass', [s * 0.099, 0.044, -0.063], [s * 0.029, -0.125, -0.098], 0.003, 5, gold);
  }
  for (let i = 0; i < 4; i++) {
    const y = -0.149 - i * 0.054;
    b.box('paint', [0, y, -0.084], [0.091, 0.023, 0.013], 0.004, leather);
    for (const s of sides) b.rod('brass', [s * 0.032, y, -0.093], [s * 0.032, y, -0.086], 0.006, 7, gold);
  }
  b.box('brass', [0, -0.374, -0.081], [0.059, 0.043, 0.015], 0.003, gold);
  b.box('paint', [0, -0.374, -0.092], [0.044, 0.027, 0.008], 0.002, leather);
}

function orders(b: Batch) {
  b.box('paint', [0, 0, 0], [0.326, 0.238, 0.024], 0.006, parchment);
  for (const s of sides) {
    b.rod('paint', [s * 0.159, 0.117, -0.014], [0, -0.012, -0.014], 0.0034, 5, 0x896344);
  }
  b.box('paint', [0, 0, -0.014], [0.325, 0.03, 0.004], 0, red);
  b.rod('paint', [0, 0, -0.028], [0, 0, -0.014], 0.038, 16, red);
  b.hoop('brass', [0, 0, -0.029], 0.024, 0.002, [0, 0, 0], 16, 5, gold);
  b.box('brass', [0, 0, -0.03], [0.022, 0.022, 0.004], 0, gold, [0, 0, Math.PI / 4]);
}

function scroll(b: Batch) {
  b.rod('paint', [-0.242, 0, 0], [0.242, 0, 0], 0.049, 24, parchment);
  b.rod('paint', [-0.024, 0, 0], [0.024, 0, 0], 0.051, 22, red);
  for (const side of sides) {
    b.rod('timber', [side * 0.242, 0, 0], [side * 0.278, 0, 0], 0.023, 12, 0x57462e);
    b.rod('brass', [side * 0.269, 0, 0], [side * 0.284, 0, 0], 0.048, 14, gold);
    b.rod('brass', [side * 0.22, 0, 0], [side * 0.226, 0, 0], 0.051, 20, gold);
  }
}

const exhibits = [buckles, jacket, orders, scroll];

export function display(actor: Actor, clothes: Wardrobe, i: number) {
  const prop = clothes.piece('Competing submission ' + i, exhibits[i]);
  actor.group.add(prop);
  return prop;
}

export function speaker(actor: Actor, prop: T.Group, i: number, s: Operation, view: View, contacts: Contacts, dt: number) {
  if (s.stage !== 'present' || s.part !== i) {
    actor.hide();
    return;
  }
  const target = focus(judges[1]);
  const lift = T.MathUtils.smoothstep(s.show, 0.14, 1.16) * (1 - T.MathUtils.smoothstep(s.show, 6.47, 7.26));
  const yaw = heading(mount, target) + 0.828 + lift * (0.233 + 0.102 * Math.sin(s.show * 1.44));
  const next = actor.place(view, mount, yaw, dt, contacts);
  if (next < 0) return;
  const pose: RiderPose = { state: 'idle' };
  const height = (i === 1 ? 1.232 : 1.126) + lift * 0.207 + 0.014 * Math.sin(view.now * 3.67);
  const reach = -0.318 - lift * 0.103;
  const turn = -0.209 - lift * (0.133 + Math.sin(s.show * 2.21) * 0.089);
  prop.position.set(0, height, reach);
  prop.rotation.y = turn;
  const half = [0.147, 0.194, 0.157, 0.191][i];
  for (const side of sides) {
    const x = Math.cos(turn) * side * half;
    const z = reach - Math.sin(turn) * side * half;
    if (i === 3) {
      actor.hand(pose, side, x, height - 0.041, z - 0.002, 1, [0, 0.32, -0.91], [0, 0.93, 0.22], 0.46);
    } else {
      actor.hand(pose, side, x, height, z, 1, [-side * 0.23, i === 0 ? -1 : 0.67, -0.82],
        [-side, 0.09, 0], i === 0 ? 0.69 : 0.374);
    }
  }
  actor.nod = -0.069 * Math.sin(3.76 * s.show + i) - 0.19 * (1 - lift);
  actor.pose(next, pose, target, true);
}

export function judge(actor: Actor, i: number, s: Operation, view: View, contacts: Contacts, dt: number) {
  const official = i === 1;
  const presenting = s.stage === 'present';
  const briefing = s.stage === 'planning' && s.intro < 19.2 && official;
  if (!presenting && !briefing) {
    actor.hide();
    return;
  }
  // Turn before walking out through the arch. The sweeping right turn
  // in the next room takes the commandant behind the wall of the hall.
  const exit = briefing ? Math.max(0, s.intro - 10.18) : 0;
  const step = Math.max(0, exit - 0.46) * 1.81;
  const radius = 1.28;
  const turn = limit((step - 5.14) / radius, 0, Math.PI / 2);
  const pos = presenting ? judges[i] : {
    x: 0.79 + radius * (1 - Math.cos(turn)) + Math.max(0, step - 5.14 - radius * turn),
    y: 0,
    z: 96.58 - Math.min(5.14, step) - radius * Math.sin(turn)
  };
  const target = presenting ? (s.part < 4 ? focus(mount) : lectern) : focus(s.player);
  const facing = heading(pos, target);
  const yaw = facing + angle(turn - facing) * T.MathUtils.smoothstep(exit, 0, 0.58);
  const next = actor.place(view, pos, yaw, dt, contacts);
  if (next < 0) return;
  const reaction = s.mood === 1 ? 1 : s.mood === 2 ? -1 : 0;
  const t = view.now + i * 2.87;
  const speaks = official && ((briefing && s.intro < 11.2) || s.part > 4);
  const pose: RiderPose = { state: step ? 'move' : 'idle', phase: step * 4.01, speed: step ? 1.81 : 0 };
  actor.nod = !presenting ? 0.026 * Math.sin(t * 4.2) :
    reaction < 0 ? -0.093 : reaction * -0.102 * (1 + Math.sin(t * 5.21));
  if (!exit) {
    if (reaction > 0 && !official) {
      for (const side of sides) {
        actor.hand(pose, side, side * (0.082 + 0.061 * Math.sin(t * 11.2)), 1.281 + side * 0.026, -0.311, 1,
          [0.023, 0.72, -0.631], [-side, 0, 0], 0.096);
      }
    } else {
      actor.hand(pose, 1, speaks ? 0.249 : 0.087, speaks ? 1.241 + 0.128 * Math.sin(t * 2.85) : 1.104,
        speaks ? -0.343 : -0.244, 0.886, [-0.4, speaks ? 0.17 : -0.6, -0.71], [0, 1, 0.16], 0.172);
      actor.hand(pose, -1, -0.068, 1.083, -0.191, 0.838, [1, -0.37, -0.25], [0, 0.31, 1], 0.488);
      if (reaction < 0) pose.gazeYaw = 0.14 * sinSlow(t);
    }
  }
  actor.pose(next, pose, exit ? undefined : target, speaks, reaction > 0 ? 0.28 : 0);
}

const sinSlow = (t: number) => Math.sin(t * 3.1);

export function reserve(actor: Actor, i: number, s: Operation, view: View, contacts: Contacts, dt: number) {
  const x = i < 5 ? 26 + (i - 2) * 0.835 : 43 + (i - 6.5) * 0.865;
  const pos = { x, y: 0, z: 81.94 + 0.118 * Math.cos(i * 4.63) };
  const target = s.part < 4 ? focus(mount) : s.part === 4 ? lectern : focus(judges[1]);
  const next = actor.place(view, pos, heading(pos, target), dt, contacts);
  if (next < 0) return;
  const t = view.now + i * 1.26;
  const cheer = s.mood === 1;
  const pose: RiderPose = { state: cheer ? 'win' : 'idle' };
  if (cheer && i % 2) {
    actor.hand(pose, 1, 0.279, 1.94 + 0.09 * Math.sin(t * 8.3), -0.136, 1,
      [0.1, 1, 0], [-1, 0, 0], 0.93);
  } else if (cheer) {
    for (const side of sides) actor.hand(pose, side, side * (0.094 + 0.07 * Math.sin(t * 11.4)),
      1.272 + side * 0.036, -0.314, 1, [0, 1, -0.6], [-side, 0, 0], 0.119);
  }
  actor.nod = s.mood === 2 ? -0.124 : Math.sin(t * 1.94) * 0.029;
  actor.pose(next, pose, target, false, cheer ? 0.74 : 0);
}
