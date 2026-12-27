import { clamp, ease, wrap } from '../sim/course';

type Key = [seconds: number, ...values: number[]];

export const period = 76;
const tau = Math.PI * 2;

// Cubic Hermite interpolation with timed keys. Average the two adjoining
// velocities at each key so that the camera never stops at a waypoint.
function path(keys: Key[], t: number, loop = false) {
  const end = keys.length - 1;
  if (loop) t = (t % period + period) % period;
  else t = clamp(t, keys[0][0], keys[end][0]);
  let i = 0;
  while (i < end - 1 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const before = keys[i - 1] ?? keys[loop ? end - 1 : 0];
  const after = keys[i + 2] ?? keys[loop ? 1 : end];
  const dt = b[0] - a[0];
  const lead = a[0] - before[0] + (loop && i === 0 ? period : 0);
  const tail = after[0] - b[0] + (loop && i === end - 1 ? period : 0);
  const u = (t - a[0]) / dt;
  const d = ease(u), l = u * (1 - u) * (1 - u), r = u * u * (u - 1);
  const result = [];
  for (let k = 1; k < a.length; k++) {
    const delta = b[k] - a[k];
    const v = lead > 0 ? 0.5 * (delta + (a[k] - before[k]) * dt / lead) : 0;
    const w = tail > 0 ? 0.5 * (delta + (after[k] - b[k]) * dt / tail) : 0;
    result.push(a[k] + d * delta + l * v + r * w);
  }
  return result;
}

// Eye in metres, yaw and pitch in radians, horizontal lens shift, vertical
// field of view. The long descent follows the valley, then climbs the keep.
const valley: Key[] = [
  [0, 69, 74, 28, 0.792, -0.244, 0.586, 50],
  [3.5, 55.2, 73.7, 35.2, 0.795, -0.243, 0.605, 50],
  [7, 41.5, 66, 42, 0.78, -0.26, 0.609, 51],
  [11, 38, 42, 28, 0.75, -0.25, 0.59, 51],
  [15, 37, 20, -7, 0.75, -0.24, 0.5, 50],
  [20, 38, -10, -73, 0.77, -0.128, 0.365, 50],
  [26, 50, -48, -132, 0.84, 0.07, 0.25, 49],
  [32, 69, -65, -165, 0.883, 0.328, 0.25, 52],
  [39, 104, -65, -176, 0.81, 0.392, 0.21, 59],
  [45, 128, -41, -186, 0.65, 0.365, 0.27, 61],
  [51, 147, -6, -174, 0.49, -0.018, 0.26, 61],
  [57, 154, 26, -135, 0.318, -0.322, 0.3, 53],
  [63, 141, 58, -86, 0.263, -0.394, 0.43, 51],
  [68, 98, 79, -16, 0.514, -0.35, 0.513, 51],
  [72, 84, 76, 20, 0.706, -0.266, 0.55, 50],
  [period, 69, 74, 28, 0.792, -0.244, 0.586, 50]
];

const crossing: Key[] = [
  [0, 82, 70.6, 15.15], [3.5, 68.2, 70.9, 22.4], [7, 54, 70.5, 29.3],
  [11, 37, 64, 38], [17, 18, 72, 26], [25, 29, 44, -74],
  [32, 69, 29, -190], [39, 143, 23, -312], [46, 276, 30, -291],
  [53, 302, 72, -162], [60, 225, 95, -81], [67, 132, 76, -24],
  [71, 102.5, 71, 4], [period, 82, 70.6, 15.15]
];

export function titleView(t: number) {
  const [x, y, z, yaw, pitch, shift, fov] = path(valley, t, true);
  return { x, y, z, yaw, pitch, shift, fov };
}

// A second, wider turn lets the hatchling stay outside the larger
// wingspan without sliding sideways when the leader changes heading.
const companion: Key[] = [
  [0, 87.5, 74.6, -13.5], [3.5, 75, 75.4, -6.3], [7, 60, 74, 2.5],
  [11, 47, 70, 11], [15, 34, 81, 14], [19, 36, 85, 2],
  [25, 50, 52, -52], [32, 81.6, 34, -162.6], [39, 137.5, 27, -285.8],
  [46, 246, 33, -287.8], [53, 285, 75, -183.5], [60, 226, 98, -110.4],
  [67, 133, 79, -52], [71, 102, 76, -23], [period, 87.5, 74.6, -13.5]
];

function flying(keys: Key[], t: number) {
  const [x0, y0, z0] = path(keys, t - 0.52, true);
  const [x, y, z] = path(keys, t, true);
  const [x1, y1, z1] = path(keys, t + 0.52, true);
  const yaw = Math.atan2(x1 - x0, z0 - z1);
  const pitch = Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0));
  const turning = wrap(Math.atan2(x1 - x, z - z1) - Math.atan2(x - x0, z0 - z));
  const roll = clamp(3.25 * turning, -0.68, 0.68) + 0.12 * Math.cos(t * tau * 5 / period);
  return { x, y, z, yaw, pitch, roll };
}

export function crossingView(t: number) {
  return flying(crossing, t);
}

export function companionView(t: number) {
  return flying(companion, t);
}

export function escort(t: number, i: number) {
  const phase = t * tau * (i === 2 ? -1 : 1) / period + [0.92, 2.77, 4.83][i];
  const radius = [107, 174, 150][i];
  const a = Math.sin(phase), b = Math.cos(phase);
  return {
    x: 164 + radius * a,
    y: [38, 58, 97][i] + Math.sin(3 * phase + i) * 6,
    z: -211 + radius * b,
    yaw: Math.atan2(b, a) + (i === 2 ? Math.PI : 0),
    pitch: Math.atan((i === 2 ? -18 : 18) * Math.cos(3 * phase + i) / radius),
    roll: (i === 2 ? 0.31 : -0.43) + 0.13 * Math.cos(phase)
  };
}

export function departureEscort(t: number, i: number) {
  const a = 1.26 + i * 0.47 + t * 0.184;
  const r = 81 + i * 22;
  return {
    x: 110 + r * Math.sin(a), y: 26 + 11 * i + 14 * Math.sin(a * 2),
    z: -148 + r * Math.cos(a), yaw: Math.PI / 2 - a,
    pitch: Math.atan(28 * Math.cos(a * 2) / r), roll: -0.51
  };
}

// Circle the launch ring, beginning at the rider's shoulder and revealing
// the academy below as the other mounts form up over the valley.
const summit: Key[] = [
  [0, 6.1, 8.3, 15.3, -1.41, 3.63, 0.8, 0, 46],
  [2.9, 0.7, 8.9, 16.6, -0.6, 3.75, 0.5, 0, 51],
  [6.4, -11.8, 11.1, 14.6, 1.7, 3.44, -0.7, 0.05, 53],
  [10, -19.4, 18.1, 17.8, 4.6, 4, -3.6, 0.29, 49],
  [15, -23.4, 23, 19, 6, 3.5, -6.8, 0.39, 49],
  [23, -22, 23.6, 13, 6, 4.5, -4, 0.42, 54],
  [34, -22, 20, 12.1, 4, 3.5, -2, 0.38, 55],
  [44, -18, 16.7, 15.3, 3.4, 4.1, -4.5, 0.41, 53],
  [57, -21, 20, 20.4, 6.3, 3.8, -5.4, 0.46, 51]
];

export function departureView(t: number) {
  const [x, y, z, tx, ty, tz, shift, fov] = path(summit, t);
  return { x, y, z, tx, ty, tz, shift, fov };
}
