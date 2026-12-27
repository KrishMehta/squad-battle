import { warMap } from './intelligence';
import { limit, slide } from './space';
import type { Operation } from './state';

export const rollTime = 2.6;
const turnTime = 0.54;
const ease = (v: number) => limit(v) ** 2 * (3 - 2 * limit(v));

// The panel, the sleeve, both pairs of hands and a restored save use
// the same clock. The last half second tips the roll into Violet's arms.
export function rolling(remaining: number) {
  const curl = ease((rollTime - remaining) / (rollTime - turnTime));
  const pleat = ease((1.29 - remaining) / 0.74);
  const turn = ease(1 - remaining / turnTime);
  return { curl, pleat, turn };
}

export function followSheet(s: Operation, dt: number) {
  const p = s.player;
  const { curl } = rolling(s.folding);
  const side = p.z > warMap.z ? 1 : -1;
  // Step up to the paper, then give ground to the moving staves. Keep
  // looking in the original direction and leave the player in control of it.
  const back = 0.15 * p.low + 0.115 * ease((s.folding - 0.46) / 0.54);
  const dx = warMap.x - 0.64 - 0.71 * curl - back - p.x;
  const dz = warMap.z + side * (0.193 + 0.55 * (1 - curl)) - p.z;
  const travel = Math.min(1 - Math.exp(-dt * 9.6), 2.14 * dt / Math.max(0.001, Math.hypot(dx, dz)));
  const { x, z } = p;
  slide(p, dx * travel, dz * travel, s.leaves);
  const step = Math.hypot(p.x - x, p.z - z);
  p.vx = (p.x - x) / dt;
  p.vz = (p.z - z) / dt;
  p.speed = step / dt;
  p.gait += Math.PI * step / (0.61 + 0.094 * p.speed - 0.17 * p.low);
  if (s.folding < 0.88) p.crouching = false;
}
