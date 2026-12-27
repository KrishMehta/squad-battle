import type { Room, SoundFrame, SoundPoint } from './types';

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

// Direct and reflected sound travel independently. The shortest delay is
// the first strong return from a nearby wall, not the room's decay time.
export const rooms = {
  open:     { delay: 0.113, decay: 0.91, wet: 0.11, warmth: 0.77 },
  court:    { delay: 0.044, decay: 1.37, wet: 0.22, warmth: 0.69 },
  hall:     { delay: 0.028, decay: 2.29, wet: 0.36, warmth: 0.53 },
  corridor: { delay: 0.011, decay: 1.24, wet: 0.27, warmth: 0.46 },
  stairs:   { delay: 0.006, decay: 1.65, wet: 0.34, warmth: 0.37 },
  office:   { delay: 0.017, decay: 0.57, wet: 0.16, warmth: 0.74 },
  gym:      { delay: 0.023, decay: 1.31, wet: 0.24, warmth: 0.63 }
} as const;

export function roomFor({ room, scene }: SoundFrame): Room {
  if (room) return room;
  if (scene === 'mats') return 'gym';
  if (scene === 'briefing' || scene === 'presentation') return 'hall';
  if (scene === 'heist' || scene === 'escape') return 'corridor';
  return 'open';
}

// Derive a reproducible stereo impulse. The first opposing walls arrive at
// different times in each ear. Surfaces absorb treble at each later bounce.
export function impulse(room: Room, rate: number, right: boolean) {
  const { delay, decay, warmth } = rooms[room];
  const tail = new Float32Array(Math.ceil((delay + decay) * rate));
  let seed = right ? 9937 : 123457;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  const fall = Math.exp(-6.908 / (rate * decay)); // -60 dB after one decay time
  let level = 1;
  let filtered = 0;
  const absorb = 0.03 / decay / rate;
  for (let i = Math.floor((delay + 0.015) * rate); i < tail.length; i++) {
    const weight = warmth + (1 - level) * (0.95 - warmth) + absorb * i;
    filtered = weight * filtered + (1 - weight) * (2 * random() - 1);
    tail[i] = level * filtered;
    level *= fall;
  }
  // Equalise the reflected energy before setting the room's wet level.
  let energy = 0;
  for (let i = 0; i < tail.length; i++) energy += tail[i] * tail[i];
  const scale = 0.62 / Math.sqrt(energy);
  for (let i = 0; i < tail.length; i++) tail[i] *= scale;
  for (let i = 0; i < 5; i++) {
    const offset = (right === (i % 2 === 0) ? 0.0037 : 0) + 0.002 * random();
    const at = Math.round((delay + offset + i * (0.004 + delay * 0.38)) * rate);
    tail[at] += (i % 2 ? -0.48 : 0.58) / (1 + i * 0.55);
  }
  return tail;
}

// Three stores camera right and backward in columns 0 and 2 of matrixWorld.
// Projection onto right avoids a stereo flip when looking up or banking.
export function placement(m: ArrayLike<number>, at: SoundPoint, obstruction: number, range: number, side = 0) {
  const x = at.x - m[12], y = at.y - m[13], z = at.z - m[14];
  const distance = Math.hypot(x, y, z);
  const d = Math.max(0.55, distance);
  const right = (m[0] * x + m[1] * y + m[2] * z) / d;
  const behind = clamp((m[8] * x + m[9] * y + m[10] * z) / d);
  const blocked = clamp(obstruction);
  const direct = 1 / Math.sqrt(1 + (distance / range) ** 2);
  const limit = clamp(2.2 - distance / (range * 4.5));
  return {
    distance,
    gain: direct * limit * (1 - blocked * 0.78) * (1 - behind * 0.14),
    pan: clamp(right * (0.96 - blocked * 0.32) + side * direct, -1, 1),
    cutoff: 540 + 14300 * (1 - behind * 0.63) * (1 - blocked) ** 2 / (1 + distance / (range * 3.1))
  };
}

// Patrol boots are heavier than the squad's soft shoes. In the study the
// desk is over 17 m from the patrol route. Let the stone gallery carry sound
// to a motionless listener even while the squad remains undetected.
export function patrol(m: ArrayLike<number>, at: SoundPoint, frame: SoundFrame, strength: number, blocked: number) {
  const level = Math.abs(at.y - m[13]) < 3.8;
  const sentry = strength >= 0.72 && level;
  const distance = Math.hypot(at.x - m[12], at.z - m[14]);
  const listening = sentry && frame.study && (frame.speed ?? 0) < 0.65 && blocked < 0.91;
  const close = distance < 5.8 && (frame.tension ?? 0) > 0.12;
  return {
    range: listening ? 7.4 : 3.85,
    hush: sentry && (close || (listening && distance < 21.5))
  };
}

// Wind enters the study through the north windows. Outside, the same
// north wind spreads across the courtyard and follows the camera's yaw.
export function nightAir(m: ArrayLike<number>, room: Room, study = false) {
  if (study) {
    const window = placement(m, { x: 0, y: 15, z: -128 }, 0, 8);
    return { level: 0.057 + window.gain * 0.16, pan: window.pan * 0.58 };
  }
  const outside = room === 'court' || room === 'open';
  return { level: outside ? 0.23 : room === 'office' ? 0.09 : 0.061, pan: -m[2] * (outside ? 0.38 : 0.15) };
}

export function windAt({ scene, speed = 0, bank = 0 }: SoundFrame) {
  const gust = scene === 'race' ? clamp(speed / 56) : 0;
  const lean = scene === 'race' ? clamp(bank, -1.2, 1.2) : 0;
  return {
    level: 0.16 + 0.61 * gust ** 1.48 + 0.07 * Math.abs(lean),
    speed: 0.8 + 0.61 * gust,
    pan: -0.24 * lean
  };
}

// Start the pressure swell just before the fastest part of the downstroke.
// Account for a wrapped or unwrapped animation clock, and ignore checkpoint jumps.
export function downstroke(before: number, now: number) {
  const step = Math.atan2(Math.sin(now - before), Math.cos(now - before));
  return step > 0 && step < 1.5 && Math.sin(before - 2.04) < 0 && Math.sin(now - 2.04) >= 0;
}
