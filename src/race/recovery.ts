import { clamp, ease } from '../sim/course';
import type { Flight } from '../sim/flight';
import { translate } from '../sim/land';
import type { RaceTerrain } from './terrain';

export interface Fall {
  time: number;
  side: number;
  room: number;
  crossedFinish?: boolean;
}

export function slip(f: Flight, land: RaceTerrain): Fall {
  let clearance = f.clearance;
  for (let j = 1; j <= 12; j++) {
    const at = translate(f, f.yaw, 0.18 * f.speed * j);
    clearance = Math.min(clearance, f.y - land.top(at.x, at.z, 4));
  }
  return { time: 0, side: f.roll < 0 ? -1 : 1, room: ease((clearance - 7) / 28) };
}

export const landingTime = 2.12;
export const recoveryTime = 3.57;

export function motion(fall: Fall, clearance: number) {
  const { time: t, side } = fall;
  const room = Math.min(fall.room, ease((clearance - 7) / 24));
  const u = clamp(t / landingTime);
  const away = Math.sin(Math.PI * u) ** 2;
  const release = clamp((t - landingTime) / (recoveryTime - landingTime));
  const catchUp = ease(release);
  const eject = 1 - ease(t / 0.43);
  // The rider keeps moving on the original heading while the dragon dives
  // faster than gravity, then rolls back underneath her. At the catch both
  // position and velocity coincide. A low pass shortens the available drop.
  const gravity = 4.905 * (u * landingTime) ** 2;
  const velocity = 3.6 - 9.81 * landingTime;
  const braking = velocity * (recoveryTime - landingTime) * release * (1 - release) ** 2;
  const fallY = room * ((3.6 * u * landingTime - gravity) * (1 - catchUp) + braking);
  const separation = (1.12 + 4.71 * room) * away;
  const lateral = side * (1.2 + 3.34 * room) * away;
  const dip = Math.max(-clearance + 5, fallY - separation);
  const impact = Math.sin(Math.PI * clamp((t - landingTime) / 0.46));
  return {
    dip, separation, lateral, away, impact, eject,
    pitch: room * (-0.57 * Math.sin(Math.PI * u) + 0.34 * Math.sin(Math.PI * catchUp)),
    roll: side * 0.54 * Math.sin(2 * Math.PI * u),
    catchUp
  };
}
