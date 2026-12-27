import { clamp, ease, mix, wrap, type Point } from '../sim/course';
import { bearing, distance } from '../sim/land';
import { finish, legs, length, type Mark } from './route';
import { soffit, span, type RaceTerrain } from './terrain';

export const order = [11, 4, 14, 9, 13, 7, 12, 8];
const heats = [1, 3, 6, 9, 12, 15, 18, 21];
const noise = (n: number) => Math.sin(113.7 * n + 7.4) * 0.5 + 0.5;

export interface PilotPosition extends Point {
  model: number;
  yaw: number;
  pitch: number;
  roll: number;
  phase: number;
  rate: number;
  power: number;
  active: boolean;
}

function interpolate(a: number, b: number, u: number, v: number, s: number) {
  // Cubic Hermite curve. The two directions coincide on both sides of a
  // gate and shorten on tight corners so the pilot stays inside the pass.
  const tangent = (u * (1 - s) - v * s) * s * (1 - s);
  const slope = (b - a) * 6 * s * (1 - s) + u * (1 - 4 * s + 3 * s * s) + v * (3 * s * s - 2 * s);
  return { value: mix(a, b, ease(s)) + tangent, slope };
}

function coursePoint(gates: Mark[], leg: number, u: number, pilot: PilotPosition) {
  const a = gates[leg - 1], b = gates[leg], before = gates[Math.max(0, leg - 2)];
  const after = gates[Math.min(finish, leg + 1)];
  const d = distance(a, b);
  const left = d / (distance(before, a) + d);
  const right = d / (distance(b, after) + d);
  const at = (axis: keyof Point) => interpolate(a[axis], b[axis],
    (b[axis] - before[axis]) * left, (after[axis] - a[axis]) * right, u);
  const x = at('x'), y = at('y'), z = at('z');
  pilot.x = x.value;
  pilot.y = y.value;
  pilot.z = z.value;
  pilot.yaw = Math.atan2(x.slope, -z.slope);
  pilot.pitch = Math.atan2(y.slope, Math.hypot(x.slope, z.slope));
  const entering = wrap(bearing(a, b) - bearing(before, a));
  const leaving = wrap(bearing(b, after) - bearing(a, b));
  pilot.roll = clamp(0.59 * (entering * ease(1 - 2.6 * u) + leaving * ease(2.6 * u - 1.6)), -0.99, 0.99);
}

// The flying heat shares the course with the player. The other recorded
// heats only need split times. Every rival banks through their own turns
// and chooses which of the tight gaps to attempt before setting off.
function entrant(id: number, seed: number, difficulty: number) {
  const n = id * 43 + seed % 9151;
  const risk = 0.85 - id * 0.033;
  const route = legs.map(leg =>
    leg.cut && noise(n * 2 + leg.cut.id) < risk ? leg.cut : leg.outside);
  const splits = [0];
  const cruise = 31.9 - 0.47 * id + 0.88 * noise(n) + 1.37 * difficulty;
  for (let j = 1; j <= finish; j++) {
    const a = route[j - 1], b = route[j];
    const d = distance(a, b);
    const thrust = 2.9 * Math.sin(0.97 * j + n) + 1.5 * Math.cos(j * 1.74 - n);
    const pull = (b.y - a.y) / d;
    const speed = clamp(cruise + thrust - 19 * pull, 13, 54);
    const slip = b.inside && noise(n * 3 + j * 1.21) < 0.22 ? 4.9 : 0;
    splits[j] = splits[j - 1] + d / speed + slip;
  }
  const at: PilotPosition = { model: -1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, phase: 0, rate: 0, power: 0, active: false };
  return { id, route, splits, leg: 1, at };
}

export class Field {
  readonly positions: PilotPosition[] = [];
  private readonly pilots;
  private readonly heat;

  constructor(seed: number, player: number, difficulty: number) {
    this.pilots = Array.from({ length: 23 }, (_, i) => entrant(i, seed, difficulty));
    this.heat = heats.map((id, i) => {
      const pilot = this.pilots[id];
      pilot.at.model = order[i] === player ? 1 : order[i];
      this.positions.push(pilot.at);
      return pilot;
    });
  }

  place(seconds: number, metres: number) {
    let rank = 1;
    for (const pilot of this.pilots) {
      this.segment(pilot, seconds);
      const { leg, splits } = pilot;
      if (seconds >= splits[finish]) rank++;
      else if (metres < length) {
        const u = clamp((seconds - splits[leg - 1]) / (splits[leg] - splits[leg - 1]));
        if (mix(legs[leg - 1].distance, legs[leg].distance, u) > metres) rank++;
      }
    }
    return rank;
  }

  private segment(pilot: ReturnType<typeof entrant>, t: number) {
    const { splits } = pilot;
    while (pilot.leg < finish && t > splits[pilot.leg]) pilot.leg++;
    while (pilot.leg > 1 && t < splits[pilot.leg - 1]) pilot.leg--;
  }

  locate(seconds: number, f: Point & { yaw: number }, land: RaceTerrain) {
    let wake = 0;
    for (const [i, p] of this.heat.entries()) {
      // A staggered line opens room to launch from the summit.
      const t = seconds + [2.75, 1.2, 2.2, 3.7, 0.33, 1.7, 2.9, 0.86][i] * (1 - ease(seconds / 33));
      const { at, splits } = p;
      at.active = t >= 0 && t < splits[finish];
      if (!at.active) continue;
      this.segment(p, t);
      const u = clamp((t - splits[p.leg - 1]) / (splits[p.leg] - splits[p.leg - 1]));
      coursePoint(p.route, p.leg, u, at);
      const side = i % 2 ? -1 : 1;
      const opening = 1 - ease(seconds / 18);
      const arch = p.route[36].inside ? ease((87 - Math.hypot(at.x - span.x, at.z - span.z)) / 54) : 0;
      const wide = 16.4 + 5.2 * Math.sin(t * 0.48 + i) + opening * (6 + (i >> 1) * 18);
      const lane = side * mix(wide, 7.4, arch);
      const drift = 0.63 * Math.sin(t * 2.5 + i * 0.67);
      at.x += lane * Math.cos(at.yaw);
      at.z += lane * Math.sin(at.yaw);
      at.y += drift + (i % 4 - 1.5) * 6.8 + 18 * opening;
      const dx = at.x - f.x, dz = at.z - f.z;
      const along = dx * Math.sin(f.yaw) - dz * Math.cos(f.yaw);
      const lateral = dx * Math.cos(f.yaw) + dz * Math.sin(f.yaw);
      // Cross above the occupied lane instead of adding a constant rise.
      // A lower pilot needs more lift to clear the faster mount's back.
      const crossing = ease((61 - Math.hypot(dx, dz)) / 37);
      const separation = Math.max(0, f.y + 14.8 - at.y) * ease((at.y - f.y + 132) / 75);
      at.y += separation * crossing;
      // Under the hanging road, the trailing pair passes under the
      // leaders instead of being crowded against the masonry.
      const under = p.route[36].inside ? ease((12 - Math.abs(t - splits[36])) / 8) : 0;
      for (let j = 0; j < i; j++) {
        const leader = this.positions[j];
        if (!leader.active) continue;
        const d = Math.hypot(at.x - leader.x, at.z - leader.z);
        if (d > 83) continue;
        const delta = leader.y - at.y;
        const pass = mix(Math.max(0, delta + 10.5), Math.min(0, delta - 10.5), under);
        const reach = 56 + 27 * ease((Math.abs(pass) - 16) / 34);
        at.y += pass * ease((reach - d) / (reach - 20)) * ease((120 - Math.abs(pass)) / 65);
      }
      if (arch > 0 && at.y > soffit(at.x) - 9) {
        at.y = mix(at.y, soffit(at.x) - 9, arch);
      }
      at.y = Math.max(at.y, land.top(at.x, at.z) + 17);
      at.rate = 3.25 + 0.57 * noise(p.id * 9 + at.model);
      at.phase = seconds * at.rate + i * 5.76;
      at.power = clamp(0.48 + at.pitch * 0.73 + 0.35 * Math.sin(0.91 * seconds + i * 2.52), 0.09, 1);
      const dy = at.y - f.y;
      if (along > 9 && along < 82 && Math.abs(wrap(at.yaw - f.yaw)) < 0.62) {
        const reach = ease((82 - along) / 29) * ease((along - 9) / 22);
        wake = Math.max(wake, reach * ease(1 - Math.hypot(lateral / 43, dy / 31)));
      }
    }
    return wake;
  }
}
