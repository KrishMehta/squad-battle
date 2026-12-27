import type { SkinnedMesh } from 'three';

import { knockdown, riseProgress } from './combat';
import { matY } from './floor';
import { clamp, mix, other, range, smooth, wrap, type Match, type Side } from './match';
import { angles, Rig, v } from './rig';

const sides = [-1, 1];
const { abs, sin, cos } = Math;

export function grappling(s: Match) {
  const tie = s.phase === 'tie' ? smooth(s.age / 0.284) : s.phase === 'throw' ? 1 : 0;
  const down = s.phase === 'throw' ? smooth((s.age - 0.103) / 0.8) :
    s.phase === 'pin' ? 1 : s.phase === 'rise' && s.riseFrom === 'pin' ? 1 - riseProgress(s) : 0;
  return { tie: tie * (1 - down), down };
}

function motion(s: Match, side: Side) {
  const f = s.players[side];
  const { tie, down } = grappling(s);
  const gap = range(...s.players);
  const close = 1 - smooth((gap - 0.76) / 0.396);
  const attack = s.hold.attacker === side;
  const clinch = tie + down;
  const release = s.phase === 'rise' ? riseProgress(s) : 0;
  const celebrate = s.phase === 'award' || s.phase === 'done';
  const award = celebrate ? smooth(s.age / 0.66) : 0;
  const win = s.leader === side ? award : 0;
  const loss = s.leader !== side ? award : 0;
  const slack = s.phase === 'entry' ? 1 - smooth(s.age / 1.49) :
    s.phase === 'rise' ? 0.53 * release * (1 - smooth((s.age - 1.49) / 0.9)) : award;
  const hit = f.move === 'strike' || f.move === 'heavy';
  const heavy = f.move === 'heavy';
  const t = f.move ? f.age / f.wind : 0;
  const extension = f.move ? smooth((t - 0.35) / 0.65) *
    (1 - smooth((f.age - f.wind - 0.045) / (f.duration - f.wind - 0.05))) : 0;
  // Once stopped, the glove recoils even if the defender drops their hands.
  const recoil = f.blocked ? smooth((f.age - f.wind) / 0.18) : 0;
  const hitWeight = hit ? extension * (1 - recoil) : 0;
  const load = hit ? smooth(t / 0.39) * (1 - smooth((t - 0.4) / 0.38)) : 0;
  const evade = f.move === 'evade' ? sin(Math.PI * f.age / f.duration) : 0;
  const seize = f.move === 'grapple' ? extension : s.phase === 'tie' && attack ? 1 - tie : 0;
  const impact = f.impact * (1 - clinch);
  const tired = clamp((55 - f.stamina) / 55);
  const yaw = f.yaw + (hit ? wrap(f.aim - f.yaw) * hitWeight * 0.8 : 0);
  const forward = f.vx * sin(yaw) - f.vz * cos(yaw);
  const lateral = f.vx * cos(yaw) + f.vz * sin(yaw);
  const speed = Math.hypot(f.vx, f.vz);
  const move = clamp(speed / 1.24) * (1 - clinch);
  const time = s.elapsed + side * 1.61;
  const breath = (0.008 + 0.01 * tired) * sin(time * (3.96 + tired * 0.66));
  return {
    f, side, time, yaw, forward, lateral, speed, move, breath, tie, down, attack, clinch,
    gap, close, win, loss, slack, heavy, hitWeight, load, evade, seize, impact, tired,
    knee: s.leader !== side ? knockdown(s) : 0, turn: s.hold.turn, strain: s.hold.strain
  };
}

type Motion = ReturnType<typeof motion>;

function step(m: Motion, side: number) {
  const { f, move, forward, lateral, speed, hitWeight, tie, down, attack, knee, turn, slack } = m;
  // Walking and lateral shuffles share the same floor displacement. The
  // swing boot overtakes the planted one before returning to the mat.
  const cycle = (f.gait + (side > 0 ? 1 : 0)) % 2;
  const swing = Math.max(0, cycle - 1);
  const stride = move * 0.46 * (cycle - 0.5 - 2 * smooth(swing)) / Math.max(0.01, speed);
  const lift = move * sin(Math.PI * swing);
  const rear = side === 1;
  const x = side * (0.184 - slack * 0.037) - lateral * stride * 0.74;
  const z = side * (0.145 - 0.092 * slack) + forward * stride * 0.78 - 0.058 * hitWeight;
  const ankle = v(x, 0.088 + 0.082 * lift + (rear ? hitWeight * 0.046 : 0), z);
  const pole = v(side * 0.33, 0, -1);
  const q = angles(-0.21 * lift - (rear ? 0.31 * hitWeight : 0), -side * (rear ? 0.39 : 0.132));
  const lead = side === turn;
  ankle.lerp(v(side * 0.265, 0.09, (lead ? -0.168 : 0.281) + 0.045 * sin(m.time * 5.31 + side)), tie);
  let toe = rear ? hitWeight * 0.29 : 0;
  if (knee || (down && attack)) {
    const forwardFoot = knee ? !rear : lead;
    const weight = knee || down;
    ankle.lerp(forwardFoot ? v(side * 0.263, 0.089, -0.344) : v(side * 0.212, 0.185, 0.531), weight);
    q.slerp(forwardFoot ? angles(0, -side * 0.232) : angles(-1.085, -side * 0.147), weight);
    pole.lerp(v(side * 0.21, forwardFoot ? 0.23 : -1, forwardFoot ? -1 : -0.37), weight);
    toe = mix(toe, forwardFoot ? 0 : 0.88, weight);
  } else if (down) {
    // The captured ankle is higher. The free foot plants for a bridge.
    const trap = lead;
    ankle.lerp(trap ? v(side * 0.124, 0.622 + m.strain * 0.065, -0.642) :
      v(side * 0.342, 0.134, -0.585 - 0.057 * sin(m.time * 5.7)), down);
    pole.lerp(v(side * 0.243, 1, -0.096), down);
    q.slerp(angles(trap ? 1.051 : 0.72, -side * 0.23, side * 0.131), down);
  }
  return { ankle, pole, q, toe };
}

function body(rig: Rig, m: Motion, dt: number, lookDown: number) {
  const { f, yaw, knee, tie, down, turn, strain, attack, move, slack, hitWeight, load, heavy, evade, seize,
    impact, time, tired, breath, win, loss } = m;
  const b = rig.joints;
  const hero = rig.rider;
  hero.group.position.set(f.x, matY, f.z);
  hero.group.rotation.set(0, -yaw, 0);
  hero.update(dt, { state: win > 0.5 ? 'win' : 'idle', stamina: f.stamina / 100, wind: 0.2 });
  const foot = sides.map(side => step(m, side));
  const twist = f.hand * ((heavy ? 0.887 : 0.39) * hitWeight - (heavy ? 0.424 : 0.159) * load);
  const slip = f.lateral * evade;
  const offset = 0.011 * sin(time * 4.1) + 0.048 * move * sin(f.gait * Math.PI) + 0.074 * slip;
  const phase = Math.PI * f.gait;
  const bounce = 0.014 * move * sin(2 * phase) + 0.008 * sin(time * 4.3);
  const pelvis = v(offset, 0.865 + bounce + 0.039 * slack - 0.097 * evade - 0.122 * seize - 0.046 * load,
    0.025 + 0.042 * m.close + 0.048 * load - 0.094 * hitWeight * (1 - 0.82 * m.close) + 0.043 * impact);
  pelvis.lerp(v(0.035 * turn * strain, 0.733 + 0.013 * sin(time * 6.96), 0.116), tie);
  pelvis.lerp(v(0, 0.464, 0.059), knee);
  if (attack) pelvis.lerp(v(-turn * 0.046, 0.47 + 0.031 * strain, 0.084), down);
  else pelvis.lerp(v(0.026 * sin(time * 4.2), 0.151 + 0.024 * sin(time * 6.7), 0.027), down);
  const rotate = -0.169 * (1 - slack) + twist * 0.53 - 0.23 * turn * tie;
  const hip = angles(-0.043 - 0.09 * seize + (attack ? -0.11 : 0.81) * down, rotate,
    -0.061 * slip - 0.018 * move * cos(phase));
  for (const [i, side] of sides.entries()) {
    const socket = b[side === 1 ? 'ThighR' : 'ThighL'].bind.clone().applyQuaternion(hip).add(pelvis);
    const { ankle } = foot[i];
    const vertical = Math.sqrt(Math.max(0.032, 0.849 ** 2 - (socket.x - ankle.x) ** 2 - (socket.z - ankle.z) ** 2));
    if (!down && !knee) pelvis.y = Math.min(pelvis.y, ankle.y + vertical + pelvis.y - socket.y);
  }
  const tilt = -0.129 * (1 - slack) - (0.18 * f.guard + 0.19 * hitWeight + 0.34 * seize +
    0.14 * evade + 0.081 * tired) * (1 - 0.69 * m.close) + 0.074 * load + 0.148 * impact - 0.16 * knee + breath;
  const lean = -0.16 * slip + 0.072 * f.stagger * impact - 0.12 * turn * tie;
  const bow = lookDown * (1 - m.close) * (1 - m.clinch) * (1 - hitWeight);
  const upper = mix(mix(tilt, -0.162 - 0.029 * strain, tie), attack ? -0.561 + 0.156 * strain : 1.42, down) - 0.204 * bow;
  const chestYaw = (-0.296 + twist) * (1 - m.clinch) + turn * (0.081 * tie - 0.196 * down);
  b.Pelvis.absolute(hip, pelvis);
  b.Spine.absolute(angles(0.63 * upper, mix(rotate, chestYaw, 0.51), lean * 0.56));
  b.Chest.absolute(angles(upper, chestYaw, lean));
  const nod = -0.104 + 0.34 * impact - 0.097 * f.guard - 0.116 * evade - 0.18 * knee -
    0.27 * loss + 0.166 * win - 0.21 * seize + 0.027 * sin(time * 2.9);
  const pitch = mix(nod, attack ? -0.628 : 0.358, down) - 0.39 * bow;
  const look = 0.041 * cos(time * 1.34) + hitWeight * f.hand * 0.062 + 0.117 * f.stagger * impact;
  const roll = -0.12 * slip + 0.118 * f.stagger * impact + 0.121 * turn * tie;
  b.Neck.absolute(angles(mix(upper, pitch, 0.6), look, roll * 0.64));
  b.Head.absolute(angles(pitch, look, roll));
  for (const [i, side] of sides.entries()) {
    const { ankle, pole, q, toe } = foot[i];
    rig.leg(side, ankle, pole, q, toe);
  }
  for (const key of ['Face', 'Eyes', 'Brow', 'Lashes']) {
    const mesh = hero.group.getObjectByName(key) as SkinnedMesh;
    const ids = mesh.morphTargetDictionary, values = mesh.morphTargetInfluences;
    if (!ids || !values) continue;
    if (ids.Blink !== undefined) values[ids.Blink] = Math.max(values[ids.Blink], 0.089 + impact * 0.69 + 0.096 * tired);
    if (ids.Look !== undefined) values[ids.Look] = -0.063 + 0.16 * f.guard - 0.31 * seize;
    if (ids.Glance !== undefined) values[ids.Glance] = -0.91 * look;
    if (ids.Smile !== undefined) values[ids.Smile] = 0.47 * win;
  }
}

function guardPalm(m: Motion, side: number, guard = m.f.guard) {
  const { close, gap, breath, impact, tired, evade } = m;
  const rear = side > 0;
  const up = (rear ? 1.439 : 1.423) + breath - tired * 0.047;
  // Leave room for both sets of knuckles when standing toe to toe.
  const depth = (rear ? 0.396 : 0.479) + 0.005 * guard - 0.049 * close;
  const reach = Math.min(depth, gap * 0.5 - (rear ? 0.084 : 0.055));
  return v(side * (0.181 - 0.051 * guard + 0.029 * impact - 0.016 * close),
    up + guard * 0.083 + impact * 0.035 - evade * 0.123, -reach);
}

function hand(rig: Rig, opponent: Rig, m: Motion, rival: Motion, side: number) {
  const { f, heavy, tie, down, knee, attack, turn, strain, slack, win, time, seize } = m;
  const active = side === f.hand;
  const weight = active ? m.hitWeight : 0;
  const load = active ? m.load : 0;
  const resting = side > 0;
  const palm = guardPalm(m, side);
  if (side === -rival.f.hand) {
    // An open guard yields below a hook or outside a straight jab.
    const yieldToPunch = (1 - f.guard) * smooth(rival.hitWeight / 0.43) * (1 - smooth((m.gap - 1.02) / 0.31));
    palm.y -= (rival.heavy ? 0.129 : 0.026) * yieldToPunch;
    palm.x += side * (rival.heavy ? 0.026 : 0.076) * yieldToPunch;
  }
  const fingers = v(-side * 0.11, 0.84, resting ? -0.52 : -0.71);
  const pressure = v(-side * 0.91, -0.32, 0.532);
  const pole = v(side * 0.091, -0.969, 0.14);
  let curl = 0.988;
  if (load) {
    palm.lerp(v(side * (heavy ? 0.384 : 0.266), 1.31, heavy ? -0.119 : -0.268), load);
    pole.lerp(v(side, -0.146, 0.53), load);
  }
  if (weight) {
    const target = rig.contact(opponent, heavy ? 'Head' : 'Chest', v(-side * 0.04, heavy ? -0.053 : 0.131, heavy ? -0.128 : -0.166));
    target.z = Math.min(-0.34, Math.max(-0.884, target.z));
    // A block catches the blow at the outside of the opposing fist.
    const guard = f.contact ? Number(f.blocked ?? false) : rival.f.guard;
    const block = smooth((guard - 0.15) / 0.51);
    if (block) {
      const cover = guardPalm(rival, -side, guard);
      cover.z -= 0.055;
      target.lerp(rig.relative(opponent, cover), block);
    }
    palm.lerp(target, weight);
    palm.x += (heavy ? 0.113 : -0.047 * (1 - block)) * side * sin(Math.PI * weight);
    fingers.lerp(v(-side * (heavy ? 0.3 : 0.096), 0.123, -1), weight);
    pressure.lerp(v(-side * 0.11, -1, 0.01), weight);
    pole.lerp(v(side * (heavy ? 1 : 0.49), heavy ? -0.27 : -0.78, 0.36), weight);
  }
  if (seize) {
    palm.lerp(rig.contact(opponent, 'Pelvis', v(-side * 0.15, 0.073, -0.087)), seize);
    fingers.lerp(v(-side * 0.25, -0.16, -1), seize);
    pressure.lerp(v(-side, 0, 0.1), seize);
    curl = mix(curl, 0.26, seize);
  }
  if (tie) {
    // Both fighters face inward. Each shoulder grip passes over the
    // other fighter's waist grip, keeping the gauntlets clear of the bands.
    const upper = side !== turn;
    const goal = upper ? rig.contact(opponent, side > 0 ? 'UpperL' : 'UpperR', v(-side * 0.03, 0.035, -0.09)) :
      rig.contact(opponent, 'Spine', v(-side * 0.16, 0.071, -0.095));
    palm.lerp(goal, tie);
    fingers.lerp(upper ? v(-side * 0.3, 0.04, -1) : v(0, -0.15, -1), tie);
    pressure.lerp(v(-side, upper ? -1.25 : -0.18, 0.075), tie);
    pole.lerp(upper ? v(side * 0.95, -0.38, 0.118) : v(side * 0.38, -0.9, 0.118), tie);
    curl = mix(curl, upper ? 0.26 : 0.49, tie);
  }
  if (knee) {
    palm.lerp(v(side * 0.29, side < 0 ? 0.191 : 0.77, -0.423), knee);
    fingers.lerp(v(0, -1, -0.16), knee);
    curl = mix(curl, 0.39, knee);
  }
  if (down) {
    if (attack) {
      const offset = v(-side * 0.064, side === turn ? 0.072 : -0.035, side === turn ? 0.097 : -0.05);
      palm.lerp(rig.contact(opponent, turn === 1 ? 'BootR' : 'BootL', offset), down);
      fingers.lerp(v(-side * 0.54, -0.065, -0.931), down);
      pressure.lerp(v(-side, -0.053, 0.24), down);
      curl = mix(curl, 0.68, down);
    } else {
      const brace = side !== turn;
      palm.lerp(brace ? v(side * 0.36, 0.023, 0.147) :
        v(side * (0.29 + 0.046 * strain), 0.453 + 0.086 * sin(time * 9.2 + side), -0.12), down);
      fingers.lerp(v(-side * 0.18, brace ? -0.03 : 0.12, -0.93), down);
      if (brace) {
        pressure.lerp(v(0, -1, 0), down);
        pole.lerp(v(side * 0.21, -0.7, 0.91), down);
      }
      curl = mix(curl, brace ? 0.03 : 0.217, down);
    }
  }
  if (slack) {
    palm.lerp(v(side * 0.31, 0.804, -0.11), slack);
    fingers.lerp(v(0, -1, 0.012), slack);
    pressure.lerp(v(-side, 0, 0), slack);
    curl = mix(curl, 0.21, slack);
    if (win && resting) {
      palm.lerp(v(0.29, 2.012 + 0.023 * sin(time * 7.5), -0.08), win);
      fingers.lerp(v(0, 1, -0.17), win);
      pole.lerp(v(0.604, -0.226, 0.861), win);
      curl = mix(curl, 0.91, win);
    }
  }
  rig.hand(side, palm, fingers, pressure, curl, pole);
}

export function animate(s: Match, rigs: [Rig, Rig], dt: number, lookDown = 0) {
  const frames = [motion(s, 0), motion(s, 1)];
  for (const m of frames) m.impact = rigs[m.side].absorb(m.impact, dt);
  body(rigs[0], frames[0], dt, lookDown);
  body(rigs[1], frames[1], dt, 0);
  for (const m of frames) {
    const rival = other(m.side);
    for (const side of sides) hand(rigs[m.side], rigs[rival], m, frames[rival], side);
  }
  for (const rig of rigs) rig.settle(dt);
}
