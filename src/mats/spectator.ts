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
      if (style === 5) {
        // Cup the hands near the mouth and keep both elbows below them.
        palm.set(side * (0.177 - 0.076 * t), 1.138 + 0.421 * t, -0.378 + 0.168 * t);
        fingers.set(-side * 0.21, 0.48, -0.84);
        pressure.set(-side, -0.046, 0.14);
        pole.set(side * 0.362, -0.85, -0.301);
        curl = 0.14;
      } else {
        const rest = style === 1 ? 1.163 : 0.94;
        palm.set(side * (0.21 + 0.046 * t), mix(rest, 2.034, t), -0.266 - 0.133 * Math.sin(Math.PI * t) + t * 0.12);
        fingers.set(-side * 0.126, -0.44 + 1.4 * t, -0.59 + 0.253 * t);
        pressure.set(-side * 0.79, 0.108, 0.56);
        pole.set(side * (0.146 + 0.118 * t), -0.94 + 0.44 * t, 0.185 + 0.165 * t);
        curl = 0.936;
      }
    } else {
      palm.set(0.288 * side, 0.793 + t * 0.056, -0.133 - t * 0.11);
      fingers.set(0.021 * side, -1, -0.29 - t * 0.26);
      pressure.set(-side * 0.81, 0.08, 0.54);
      pole.set(side * 0.31, -0.7, 0.46);
      curl = 0.34 + 0.22 * t;
    }
    rig.hand(side, palm, fingers, pressure, curl, pole);
  }
}
