import { Vector3, type Group } from 'three';

import type { RiderPose } from '../rider';
import type { Grasp } from '../rider/pose';
import type { Point } from '../sim/course';
import type { Hold } from './hands';
import { dossier, warMap } from './intelligence';
import type { Player } from './motion';
import { byDoor } from './plan';
import { lerp, limit, relative, swing, trace, type Leaves } from './space';
import { wheelAngle } from './valve';

const smooth = (x: number) => x * x * (3 - 2 * x);

// The fingers arrive before the page is lifted. The far edge clears the
// table before it turns. Sample from the mission clock so a resumed hold
// does not replay a reach or depend on how many frames have drawn.
export function pickup(age: number | undefined, range: number, reduced: boolean) {
  // The interaction radius also permits retrieving distant evidence.
  // Only lean over a desk when its near edge is within physical reach.
  if (age == null || reduced || range > 1.53 || age >= 0.55) return;
  const grasp = smooth(limit(age / 0.176));
  const lift = smooth(limit((age - 0.187) / 0.363));
  const twist = smooth(limit((age - 0.263) / 0.262));
  const support = smooth(limit((age - 0.174) / 0.226));
  const advance = smooth(limit((range - 0.648) / 0.63)) * grasp * (1 - lift);
  return { grasp, lift, twist, support, advance };
}

export const cup = (weight: number): Grasp => ({
  fingers: [0.18, 0.22, -0.94], palm: [0.13, 1, 0.22], curl: 0.26, weight, thumb: [-0.12, 0.4, -0.6]
});

export function pinch(pose: RiderPose, p: Player, take: NonNullable<ReturnType<typeof pickup>>, light?: Vector3) {
  if (!pose.rightHand || !pose.rightGrip) return;
  // Clear the desk lip, approach palm down, then turn the wrist to pinch
  // the edge between the thumb and curled fingers.
  const { twist, support } = take;
  const grip = pose.rightGrip;
  pose.rightHand.y += (0.158 + 0.324 * p.low) * Math.sin(Math.PI * take.grasp);
  grip.fingers[1] = lerp(-0.186, grip.fingers[1], twist);
  grip.fingers[2] = lerp(-1, grip.fingers[2], twist);
  grip.palm[0] *= 0.32 + 0.68 * twist;
  grip.palm[1] = lerp(-1, grip.palm[1], twist);
  grip.curl = lerp(0.061, grip.curl, twist);

  if (!pose.leftHand || !pose.leftGrip) return;
  const arc = Math.sin(Math.PI * support);
  if (light) {
    // Keep the light cupped until the other hand has the paper.
    pose.leftHand = light.lerp(pose.leftHand, support);
    pose.leftHand.x -= Math.cos(p.yaw) * arc * 0.086;
    pose.leftHand.z -= Math.sin(p.yaw) * arc * 0.086;
    const rest = cup(1);
    for (const key of ['fingers', 'palm', 'thumb'] as const) {
      const a = rest[key], b = pose.leftGrip[key];
      if (a && b) for (let i = 0; i < 3; i++) b[i] = lerp(a[i], b[i], support);
    }
    pose.leftGrip.weight += 1 - support;
    pose.leftGrip.curl = lerp(rest.curl, pose.leftGrip.curl, support);
  }
  pose.leftHand.y += (light ? 0.046 : 0.079 + 0.236 * p.low) * arc;
}

/** The simulation tracks the latch axle in the middle of a door leaf.
 * Hook the brass ring on the face currently turned toward the player. */
export function ringPoint(mark: Point, p: Point, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const face = (p.x - mark.x) * s + (p.z - mark.z) * c < 0 ? -1 : 1;
  return {
    x: mark.x + face * (0.207 * s + 0.088 * c), y: mark.y - 0.025,
    z: mark.z + face * (0.207 * c - 0.088 * s)
  };
}

export function reach(pose: RiderPose, p: Player, chest: Point, hold: Hold, leaves: Leaves, weight: number, first = false) {
  const shoulder = relative(chest, p.yaw, 0, 0.165);
  const target = new Vector3().copy(hold.reach!);
  const door = hold.door && byDoor[hold.door];
  const turn = hold.valve && !hold.valve.frozen && target.x === dossier.pump.x && target.z === dossier.pump.z;
  let grip: Grasp;
  if (hold.rolling) {
    // Press the near half of the broad sheet, then follow the outside
    // of the advancing curl. The shoulder follows the crouch height.
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const seam = target.z;
    target.z = limit(seam, p.z - 0.152, p.z + 0.119);
    const coil = limit(1 - Math.abs(target.z - seam) / 0.225);
    target.x -= 0.047 + 0.139 * coil;
    target.y = chest.y + 0.143 + 0.039 * coil;
    const towards = seam < warMap.z ? 1 : -1;
    grip = { fingers: [towards * s, 0.21, towards * c], palm: [c, 0, -s], curl: 0.14 + 0.21 * coil, weight };
  } else if (turn) {
    const a = wheelAngle(hold.valve!.age);
    target.add(new Vector3(0.219 * Math.sin(a), 0.354, 0.219 * Math.cos(a)));
    const lean = smooth(limit((target.distanceTo(shoulder) - 0.532) / 0.569)) * weight;
    pose.reach = { amount: lean, first };
    grip = { fingers: [-0.58, -0.13, -0.76], palm: [-0.56, -0.85, 0.32], curl: 0.61, weight };
  } else if (door) {
    target.copy(ringPoint(target, p, swing(door, leaves[door.id].open)));
    const close = limit((0.819 - target.distanceTo(shoulder)) / 0.176);
    grip = {
      fingers: [-0.15 - 0.57 * close, 0.084 + 0.17 * close, -1 + 0.378 * close],
      palm: [-0.14, -1, -0.08], curl: 0.124 + close * 0.593, weight,
      thumb: [-0.14, 0.097, -0.35 * close]
    };
  } else {
    grip = { fingers: [-0.16, 0.3, -0.85], palm: [0, -1, -0.12], curl: 0.22, weight };
  }
  const safe = trace(shoulder, target, leaves, 0.055);
  target.lerp(shoulder, 1 - safe).sub(shoulder).clampLength(0, turn ? 1.172 : 0.708);
  pose.rightHand = target.add(shoulder);
  pose.rightGrip = grip;
}

/** Tuck the roll under the left arm to reach a latch, and turn the long
 * ends clear of jambs while winding through narrow corridors. */
export function cradle(roll: Group, pose: RiderPose, p: Player, leaves: Leaves,
  weight: number, tuck: number, sway: number, turn = 1) {
  const yaw = -p.yaw + 0.093 * (1 - tuck);
  const angle = lerp(-Math.PI / 2, lerp(-0.061 + sway * 0.62, -1.434, tuck), turn);
  let span = Math.cos(angle);
  const end = new Vector3();
  for (const side of [-1, 1]) {
    const x = side * 0.64;
    end.set(x * span * Math.cos(yaw), x * Math.sin(angle), -x * span * Math.sin(yaw)).add(roll.position);
    span *= trace(roll.position, end, leaves, 0.072);
  }
  const tilt = -Math.acos(span);
  roll.rotation.set(0, yaw, tilt, 'YXZ');
  const hand = (x: number) => new Vector3(x, 0.009, 0.077).applyQuaternion(roll.quaternion).add(roll.position);
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const grip = (weight: number): Grasp => ({
    fingers: [-0.958 * s, 0.958 * c, -0.246], palm: [0.164 * s, -0.164 * c, -0.977],
    curl: 0.52, weight, thumb: [-0.16, 0.17, -0.374]
  });
  pose.leftHand = hand(lerp(-0.113, lerp(-0.228, -0.061, tuck), turn));
  pose.leftGrip = grip(weight);
  pose.rightHand = hand(lerp(0.063, 0.255, turn));
  pose.rightGrip = grip(weight * (1 - tuck));
}
