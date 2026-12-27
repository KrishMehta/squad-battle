import { downstroke } from '../audio/acoustics';
import type { PlayCue } from '../audio/types';
import type { Input, Outcome, Setup } from '../contracts';
import { bondFor } from '../drake/bonds';
import { clamp, damp, ease, LIP, mix, PI, SUMMIT, wrap } from '../sim/course';
import { advance, flight, guide, STEP, type Flight, type Pilot } from '../sim/flight';
import { bearing, distance, elevation, translate } from '../sim/land';
import { Field } from './field';
import { crossing, finish, legs, length, progress, type Mark } from './route';
import { landingTime, recoveryTime, slip, type Fall } from './recovery';
import { bridgeHit, type RaceTerrain } from './terrain';

export const takeoff = 10.68;
const limits = { radius: 1980, ceiling: 555 };
const start = { x: SUMMIT.x + 2.85, y: SUMMIT.y, z: -LIP - 22.5 };

function initial(index: number) {
  const f = flight(index, start, PI);
  f.y += 3.38 * bondFor(index)[0].scale;
  f.speed = 0;
  f.beat = 1.35;
  return {
    f, time: 0, intro: 0, penalty: 0, peak: 0, start: 0, gate: 1, cut: false, previousCut: false,
    grip: 1, brace: 0, falls: 0, fall: null as Fall | null, cuts: 0, precise: 0, missed: 0,
    surge: 0, strain: 0, wake: 0, gust: 0, warning: false, stroke: 0, strong: false,
    notice: '', until: 0, assisted: false, wind: 0, streak: 0, best: 0, steady: 0
  };
}
export type RaceState = ReturnType<typeof initial>;

function restore(index: number, saved: unknown) {
  const base = initial(index);
  if (!saved || typeof saved !== 'object') return base;
  const s = saved as RaceState;
  const valid = (ref: object, obj: object) => Object.entries(ref).every(([key, v]) => {
    const value = obj[key as keyof typeof obj];
    return v === null || (typeof value === typeof v && (typeof v !== 'number' || Number.isFinite(value)));
  });
  if (!s.f || !valid(base, s) || !valid(base.f, s.f) || s.f.index !== index || s.f.grounded ||
    !Number.isInteger(s.gate) || !legs[s.gate] || s.gate < 1 || s.time < 0 || s.intro < 0 ||
    (s.fall && !valid({ time: 0, side: 0, room: 0 }, s.fall))) return base;
  return { ...s, f: { ...s.f, tune: base.f.tune }, fall: s.fall ? { ...s.fall } : null };
}

export function duration(t: number) {
  const s = Math.max(0, Math.floor(t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// The same spine and summit contacts used for the final approach in The Gauntlet.
function launch(f: Flight, land: RaceTerrain, t: number, dt: number) {
  const rise = ease((t - 4.88) / 0.91);
  const bank = ease((t - 5.7) / 3.5);
  f.pitch = 0.32 * rise - 0.38 * bank;
  f.speed = 25 * ease((t - 5.06) / 2.85);
  f.beat = 1.54 + Math.max(t - 4.65, 0) * 3.17;
  f.power = ease((t - 4.15) / 0.62) * (1 - bank * 0.81);
  f.roll = -Math.sin(PI * bank) * 0.99;
  f.yaw = mix(PI, 1.13, bank);
  f.x += f.speed * Math.sin(f.yaw) * dt;
  f.z -= f.speed * Math.cos(f.yaw) * dt;
  f.y += (Math.sin(f.pitch) * f.speed + 14 * Math.sin(PI * rise)) * dt;
  f.clearance = f.y - land.top(f.x, f.z);
}

function steering(f: Flight, gate: Mark, input: Input, follow: boolean, brace: boolean, inverted: boolean) {
  const aid = guide(f, gate);
  const pitch = elevation(f, gate);
  const lift = pitch / (pitch > 0 ? 0.79 : 1.19) + 0.064 * f.roll * f.roll;
  const correction = wrap(bearing(f, gate) - f.yaw);
  const aim = follow ? 1 : 0.15 * (1 - ease((Math.abs(correction) - 0.09) / 0.23));
  const turn = input.x || aim * aid.turn;
  const drive = input.y * (inverted ? 1 : -1);
  const brake = input.held.has('brake') || (follow && !input.x && aid.brake);
  const dash = input.held.has('surge') && !brace && !brake;
  return { turn, lift: drive || clamp(lift, -1, 1) * aim, dash, brake, follow };
}

function alert(f: Flight, land: RaceTerrain, pilot: Pilot, clearance: number) {
  // A dragon can see the crest ahead. Give the rider a warning first,
  // then pull the wings up if the last safe moment to climb has arrived.
  let danger = -Infinity;
  const dir = Math.cos(f.pitch);
  for (let i = 1; i <= 4; i++) {
    const t = i * 0.38;
    const p = translate(f, f.yaw, t * f.speed * dir);
    const d = land.top(p.x, p.z, 3) + clearance - f.y - t * f.climb;
    danger = Math.max(danger, d - 5 * t * t);
  }
  if (danger > 0) {
    pilot.lift = Math.max(pilot.lift, 0.41 + 0.59 * ease(danger / 11));
    if (danger > 5) pilot.brake = true;
    pilot.dash = false;
  }
  return danger > -6;
}

export class Race {
  readonly s: RaceState;
  readonly heat: Field;
  readonly mode: Setup['mode'];
  readonly deadline: number;
  readonly difficulty: number;
  result?: Outcome;
  private seed: number;

  constructor(readonly land: RaceTerrain, setup: Setup, private cue: PlayCue = () => {},
    private checkpoint: (announce?: boolean) => void = () => {}) {
    this.mode = setup.mode;
    this.difficulty = setup.mode === 'challenge' ? 1 : setup.difficulty === 'guided' ? -1 :
      setup.difficulty === 'expert' ? 0.7 : 0;
    this.s = restore(setup.rider, setup.restored);
    this.deadline = setup.mode === 'practice' ? 1800 :
      this.difficulty < 0 ? 1200 : this.difficulty > 0 ? 780 : 900;
    this.seed = setup.seed % 4987;
    this.heat = new Field(this.seed, setup.rider, this.difficulty);
    this.heat.locate(this.s.time, this.s.f, this.land);
  }

  get raceTime() {
    return this.s.time + this.s.penalty;
  }

  get next() {
    const leg = legs[this.s.gate];
    return this.s.cut && leg.cut ? leg.cut : leg.outside;
  }

  get metres() {
    const last = legs[this.s.gate - 1];
    const prev = this.s.previousCut && last.cut ? last.cut : last.outside;
    return progress(this.s.f, this.next, prev);
  }

  get rank() {
    return this.heat.place(this.raceTime, this.metres);
  }

  get launching() {
    return this.s.intro < takeoff;
  }

  private note(message: string, seconds = 2.3) {
    this.s.notice = message;
    this.s.until = this.s.time + seconds;
  }

  private summit(dt: number, input: Input) {
    const s = this.s;
    const skip = input.pressed.has('skip') || input.pressed.has('confirm');
    if (!s.intro && !skip) this.cue('mount');
    do {
      const before = s.intro;
      s.intro = Math.min(takeoff, before + dt);
      launch(s.f, this.land, s.intro, dt);
      if (!skip && before < 5.18 && s.intro >= 5.18) this.cue('takeoff');
    } while (skip && this.launching);
    if (!this.launching) {
      this.cue('horn');
      this.checkpoint();
    }
  }

  private weather(dt: number, steer: Pilot) {
    const s = this.s, f = s.f, leg = legs[s.gate];
    const bearingWind = 0.4 * this.seed + leg.sector.from * 1.15;
    const phase = 0.024 * f.x - 0.014 * f.z + 0.97 * s.time + bearingWind;
    const pulse = 0.58 * Math.sin(phase) + 0.39 * Math.sin(phase * 1.63 + 1.8);
    const breeze = leg.sector.wind * (1 + 0.19 * this.difficulty + (s.cut ? 0.18 : 0));
    s.wind = damp(s.wind, breeze, 2.3, dt);
    const cross = Math.sin(bearingWind - f.yaw);
    const gust = s.wind * (pulse + 0.38 * cross);
    s.gust = damp(s.gust, gust, 5.7, dt);
    const weight = steer.follow ? 0.43 : 1;
    steer.turn += s.gust * 0.114 * weight;
    steer.lift = clamp(steer.lift + s.wind * Math.cos(phase + f.y * 0.034) * 0.125 * weight, -1, 1);
    const air = s.wind * Math.cos(bearingWind - f.yaw) * (1.42 + 0.7 * pulse);
    // Rising air against the escarpment sustains the wings during a
    // climb. It matters most at low airspeed and fades in a dive.
    const thermal = Math.max(0, Math.sin(f.pitch)) * 6.4;
    const lift = (1.48 + thermal) * (1 - ease((f.speed - 18) / 18));
    const push = air + s.wake * 3.3 + s.surge * 1.46 + lift - s.brace * 3.8;
    f.speed = clamp(f.speed + push * dt, 10, 58);
    s.surge = Math.max(0, s.surge - dt * 0.38);
  }

  private balance(dt: number, steer: Pilot, oldPitch: number) {
    const s = this.s, f = s.f;
    const fast = ease((f.speed - 18) / 24);
    const dive = Math.max(0, -f.pitch - 0.08) * 1.23;
    const bank = Math.abs(f.roll);
    const pull = clamp((f.pitch - oldPitch) / dt);
    const strain = (0.24 + 0.16 * fast) * bank ** 2 + 0.26 * dive ** 2 + pull * fast * 0.33 +
      0.071 * Math.abs(s.gust) + fast * 0.076 + (steer.dash && f.effort > 0.04 ? 0.058 : 0);
    s.strain = damp(s.strain, strain, 6, dt);
    if (s.fall) return;
    s.steady = Math.max(0, s.steady - dt);
    const fatigue = (1 - ease(s.steady / 2)) * s.strain * (1 + 0.21 * this.difficulty) * (1 - s.brace * 0.83);
    const recuperate = 0.113 - fast * 0.036 + 0.28 * s.brace + (steer.brake ? 0.09 : 0);
    const grip = clamp(s.grip + dt * (recuperate - fatigue));
    if (grip < 0.29 && s.grip >= 0.29) this.cue('strain');
    s.grip = grip;
    if (s.grip > 0) return;
    s.fall = slip(f, this.land);
    s.falls++;
    s.streak = 0;
    this.cue('fall');
  }

  private flying(dt: number, input: Input, inverted: boolean) {
    const s = this.s, f = s.f;
    if (input.pressed.has('use') && legs[s.gate].cut && !s.fall) {
      s.cut = !s.cut;
      this.cue('signal');
      this.note(s.cut ? 'Red line' : 'Ivory line', 1.25);
    }
    const brace = input.held.has('brace');
    s.brace = damp(s.brace, brace ? 1 : 0, 8, dt);
    s.assisted = input.held.has('follow') || this.difficulty < 0;
    const steer = steering(f, this.next, input, s.assisted, brace, inverted);
    const finishing = s.gate === finish && s.fall?.crossedFinish;
    if (s.fall) {
      const fall = s.fall;
      const before = fall.time;
      fall.time += dt;
      const aid = guide(f, this.next);
      steer.turn = finishing ? 0 : aid.turn * 0.48;
      steer.lift = finishing ? 0.51 : clamp(aid.lift, -0.19, 0.35);
      steer.dash = false;
      steer.brake = fall.time < 2.79;
      if (before < landingTime && fall.time >= landingTime) {
        this.cue('catch');
        s.penalty += 3;
        this.note('Caught  ·  +3 s');
      }
      if (fall.time >= recoveryTime) {
        s.fall = null;
        s.grip = 0.86;
        s.steady = 4;
      }
    }
    this.weather(dt, steer);
    s.warning = alert(f, this.land, steer, this.difficulty < 0 ? 17 : 12);
    const oldPitch = f.pitch;
    const hit = advance(f, steer, this.land, dt, limits);
    if (bridgeHit(f.x, f.y, f.z, 3.6)) {
      this.conclude(false, 'The bridge', 'Dive below the stone arch on the red line, or fly around the outer tower.');
      return;
    }
    if (hit) {
      this.conclude(false, 'Ground strike', 'Brake ahead of a steep turn. Start the climb before reaching the rock.');
      return;
    }
    s.strong = steer.dash;
    this.balance(dt, steer, oldPitch);
    s.peak = Math.max(s.peak, f.speed);
    if (!finishing) this.checkGate();
    else if (!s.fall) this.crossSummit();
  }

  private crossSummit() {
    this.conclude(true, 'Across the summit', 'The flight judges have your time. The next challenge is on the mats.');
  }

  private checkGate() {
    const s = this.s, f = s.f;
    const leg = legs[s.gate];
    let passed: Mark | undefined;
    let closest = Infinity, centre = 0;
    const tolerance = 1 - 0.12 * this.difficulty;
    for (const mark of [leg.outside, leg.cut]) {
      if (!mark) continue;
      const d = distance(f, mark);
      if (d > 103) continue;
      const { depth, right, rise } = crossing(f, mark);
      const radius = Math.max(Math.abs(right) / mark.width, Math.abs(rise) / mark.height);
      // Allow the nose through the gate before committing to the next turn.
      if (depth < -8 && d > mark.width * 0.48) continue;
      if (radius <= tolerance && depth <= 15) {
        passed = mark;
        centre = radius;
        break;
      }
      if (depth >= 12) closest = Math.min(closest, d);
    }
    if (!passed) {
      if (closest > 90 || s.gate === finish) return;
      s.penalty += 6;
      s.missed++;
      s.streak = 0;
      this.cue('danger', undefined, 0.46);
      this.note('Wide of the gate  ·  +6 s');
    } else {
      const precise = centre <= 0.38;
      s.cuts += Number(passed.inside);
      s.precise += Number(precise);
      s.streak = precise ? s.streak + 1 : 0;
      s.best = Math.max(s.best, s.streak);
      if (precise || passed.inside) {
        s.surge = passed.inside ? 1.15 : 0.76;
        f.effort = clamp(f.effort + (passed.inside ? 0.23 : 0.085));
      }
      this.cue('gate', undefined, precise ? 0.92 : 0.58);
      if (passed.inside) this.note('Red line  ·  clean', 1.5);
      else if (precise && s.streak === 3) this.note('Three clean gates', 1.5);
    }
    if (s.gate === finish) {
      // The judges need both rider and dragon. Give a catch in progress
      // time to land and count the final gate just once on the way out.
      if (s.fall) s.fall.crossedFinish = true;
      else this.crossSummit();
      return;
    }
    s.gate++;
    s.start = s.time;
    s.previousCut = !!passed?.inside;
    s.cut = false;
    const newSector = legs[s.gate].sector !== leg.sector;
    if (newSector) {
      this.cue('horn', undefined, 0.46);
      const nearby = this.heat.positions.find(p => p.active && distance(p, f) < 75);
      if (nearby && s.gate % 2) this.cue('call', nearby, 0.68);
    }
    if (!s.fall && !s.warning && f.clearance > 16) this.checkpoint(newSector);
  }

  private conclude(won: boolean, title: string, description: string) {
    const s = this.s;
    const rank = won ? this.heat.place(this.raceTime, length) : 24;
    this.result = {
      won, title, description, seconds: s.time, rank, stats: [
        ['Official time', duration(this.raceTime)], ['Clean centres', String(s.precise)],
        ['Red shortcuts', String(s.cuts)], ['Catches', String(s.falls)], ['Penalties', '+' + s.penalty + ' s'],
        ['Peak speed', Math.round(s.peak) + ' m/s']
      ]
    };
  }

  step(input: Input, inverted = false, dt = STEP) {
    if (this.result) return;
    if (this.launching) return this.summit(dt, input);
    const s = this.s;
    s.time += dt;
    if (this.raceTime >= this.deadline) {
      this.conclude(false, 'The gates have closed', 'Use the ivory line to stay on course. Red gates shorten the route.');
      return;
    }
    if (s.stroke++ % 5 === 0) {
      s.wake = this.heat.locate(s.time, s.f, this.land);
      for (const p of this.heat.positions) {
        if (p.active && distance(p, s.f) < 74 && downstroke(p.phase - 5 * dt * p.rate, p.phase)) {
          this.cue('wing', p, 0.24 + 0.67 * p.power);
        }
      }
    }
    this.flying(dt, input, inverted);
  }
}
