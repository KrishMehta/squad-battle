import * as T from 'three';

import type { RiderPose } from '../rider';
import { Batch } from '../scene/kit';
import { Frame, gold, type Atelier } from './craft';
import type { Hardware } from './hand-props';
import type { Player } from './motion';
import { stamp, vellum } from './paper';
import { limit } from './space';

function cover(inner: boolean) {
  const c = vellum(672, 428, inner ? 51 : 71);
  c.strokeStyle = '#763b26';
  c.lineWidth = 5;
  c.strokeRect(22, 17, 628, 394);
  c.lineWidth = 2;
  c.strokeRect(32, 27, 608, 374);
  stamp(c, 336, 110, 193);
  c.textAlign = 'center';
  c.fillStyle = '#462114';
  c.font = 'bold 53px Georgia';
  c.fillText('NIGHT PASS', 336, 219);
  c.font = 'italic 31px Georgia';
  c.fillText(inner ? 'Officer of the day' : 'Admit the bearer', 336, 264);
  for (let x = 0; x < 672; x += 6) {
    c.fillStyle = '#5128164d';
    c.fillRect(x, 284 + Math.sin(x / 12), 5.5, 2);
    c.fillStyle = '#fff7ea91';
    c.fillRect(x, 287 + Math.sin(x / 12), 5.5, 2);
  }
  return c;
}

export function nightPass(art: Atelier, hardware: Hardware) {
  const pass = new T.Group();
  pass.name = 'Folded night pass';
  const f = new Frame(new Batch(), 0, 0, 0);
  for (const side of [1, -1]) {
    const print = art.print('pass-' + side, () => cover(side > 0));
    print.emissiveIntensity = 0.19;
    art.panel(pass, print, [0, 0, side * 0.0014], 0.186, 0.1185, side > 0 ? 0 : Math.PI);
    f.box('paint', 0, -0.036, side * 0.0017, 0.18, 0.006, 0.0005, 0x72261c);
    f.rod('brass', [-0.09, -0.036, side * 0.002], [0.09, -0.036, side * 0.002], 0.00044, gold);
  }
  // A folded dispatch with cut edges, a doubled ribbon and the wax seal.
  for (const y of [-0.059, 0.059]) for (const z of [0, 0.001]) {
    f.rod('paint', [-0.093, y, z], [0.093, y, z], 0.00056, 0xedcea2);
  }
  for (const side of [-1, 1]) {
    f.box('paint', side * 0.0929, 0, 0, 0.00085, 0.118, 0.0026, 0xe3c29c);
    f.box('paint', side * 0.008, -0.055, 0.003, 0.009, 0.041, 0.0009, 0x92191b, 0, side * 0.32);
  }
  f.rod('paint', [0, -0.036, 0.002], [0, -0.036, 0.008], 0.0172, 0xb22c14, 24, 0.91);
  f.ring('paint', 0, -0.036, 0.008, 0.0149, 0.00162, 0xbf3013);
  f.ring('brass', 0, -0.036, 0.0081, 0.012, 0.00064, gold);
  for (const sign of [-1, 1]) {
    f.rod('brass', [sign * 0.006, -0.042, 0.0082], [-sign * 0.006, -0.03, 0.0082], 0.00112, gold, 6, 0.36);
  }
  hardware.bake(f.b, pass);
  return pass;
}

export const passDuration = 2.48;

export function showPass(pass: T.Group, pose: RiderPose, p: Player, age: number,
  inView: (d: number, x: number, y: number, r: number) => T.Vector3, lens: number, aspect: number, eyes: boolean, shoulder: number) {
  const reach = limit(Math.min(age / 0.38, (passDuration - age) / 0.4));
  const lift = reach ** 2 * (3 - 2 * reach);
  const depth = 0.407 + 0.064 * lift;
  const rise = 1 - lift;
  // Bring the seal across the chest when looking past the left shoulder.
  const lateral = !eyes && shoulder < 0 ? 0.004 : 0.195;
  const x = Math.min(0.474, lateral / (lens * aspect * depth));
  pass.position.copy(inView(depth, x, -0.22 - 1.35 * rise, 0.102));
  pass.rotation.set(limit(p.pitch, -0.59, 0.41) - 0.204 - rise * 0.93, -p.yaw - 0.36,
    0.146 + 0.034 * Math.sin(age * 4.17), 'YXZ');
  pose.rightHand = new T.Vector3(0.098, -0.041, 0.011).applyQuaternion(pass.quaternion).add(pass.position);
  pose.rightGrip = { fingers: [-0.26, 0.49, -1], palm: [-1, -0.05, 0.16], thumb: [-0.21, 0.26, -0.37],
    curl: 0.35, weight: eyes ? 1 : limit(lift * 1.62) };
}
