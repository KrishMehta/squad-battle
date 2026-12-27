import { clamp, mix } from './match';
import { angles, Rig, v } from './rig';

const sides = [-1, 1];

/** Poses for the seconds beside the mat, also sampled into the cheaper
 * crowd mesh. The shoulder, elbow and fingers follow the same solver as
 * the fighters. t is applause strength, with a separate breathing phase. */
export function watch(rig: Rig, style: number, t: number, phase: number, glance = 0) {
  const b = rig.joints;
  const clap = style % 3 === 0;
  const both = style % 3 === 2;
  const lead = style % 2 ? -1 : 1;
  const bias = Math.sin(phase);
  const lean = -0.083 + 0.116 * t - 0.039 * bias;
  const yaw = 0.13 * lead * (1 - t);
  b.Pelvis.absolute(angles(0, yaw), v(0.022 * lead, 0.909 + 0.016 * t, 0));
  b.Spine.absolute(angles(lean * 0.52, yaw * 0.6));
  b.Chest.absolute(angles(lean, yaw * 0.35));
  b.Neck.absolute(angles(-0.064, -glance * 0.54));
  b.Head.absolute(angles(-0.135 + t * 0.143 + 0.03 * bias, -glance, 0.034 * lead));
  for (const side of sides) {
    rig.leg(side, v(0.156 * side, 0.09, 0.091 * side * lead), v(side * 0.24, 0, -1), angles(0, -side * 0.26), 0);
    const fist = both || side === lead;
    const palm = v();
    const fingers = v(-side * 0.51, -0.65, -0.45);
    const pressure = v(-side, 0.21, 0.12);
    const pole = v(side * 0.19, -0.95, 0.18);
    let curl = 0.26;
    if (clap) {
      // Hands close in front of the sternum. Opposed fingers keep their
      // palms flat through the contact and recoil.
      const x = mix(0.166, 0.026, clamp(t * 1.21));
      const h = style === 0 ? 0.977 : 1.234;
      palm.set(side * x, h + (1.44 - h) * t + 0.028 * side, -0.296 - 0.051 * t);
      fingers.set(0.025 * side, 0.81, -0.46);
      pressure.set(-side, 0.11, 0);
      curl = 0.093;
    } else if (fist) {
      const rest = style === 1 ? 1.16 : style === 5 ? 1.28 : 0.918;
      const raise = style === 5 ? 1.54 : 2.056;
      const out = style === 5 ? 0.116 : 0.228 + 0.065 * t;
      palm.set(side * out, mix(rest, raise, t), -0.266 - 0.158 * Math.sin(Math.PI * t) + t * 0.11);
      fingers.set(-side * 0.16, -0.633 + 1.44 * t, -0.62);
      pressure.set(-side * 0.76, 0.118, 0.59);
      pole.set(side * (0.16 + 0.22 * t), -0.94 + 0.57 * t, 0.24 + 0.36 * t);
      curl = style === 5 ? 0.21 : 0.908;
    } else {
      palm.set(0.266 * side, 0.868 + t * 0.235, -0.121);
      fingers.set(0, -1, -0.12);
    }
    rig.hand(side, palm, fingers, pressure, curl, pole);
  }
}
