import { Vector3, type Group } from 'three';

import type { RiderPose } from '../rider';
import type { Grasp } from '../rider/pose';
import type { Point } from '../sim/course';
import type { Hold } from './hands';
import { warMap } from './intelligence';
import type { Player } from './motion';
import { byDoor } from './plan';
import { lerp, limit, relative, swing, trace, type Leaves } from './space';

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

export function reach(pose: RiderPose, p: Player, chest: Point, hold: Hold, leaves: Leaves, weight: number) {
  const shoulder = relative(chest, p.yaw, 0, 0.165);
  const target = new Vector3().copy(hold.reach!);
  const door = hold.door && byDoor[hold.door];
  let grip: Grasp;
  if (hold.rolling) {
    // Press the near half of the broad sheet, then follow the outside
    // of the advancing curl. The shoulder follows the crouch height.
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const seam = target.z;
    target.z = limit(seam, p.z - 0.176, p.z + 0.208);
    const coil = limit(1 - Math.abs(target.z - seam) / 0.225);
    target.x -= 0.047 + 0.139 * coil;
    target.y = chest.y + 0.085 + 0.039 * coil;
    const towards = seam < warMap.z ? 1 : -1;
    grip = { fingers: [towards * s, 0.21, towards * c], palm: [c, 0, -s], curl: 0.14 + 0.21 * coil, weight };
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
  target.lerp(shoulder, 1 - safe).sub(shoulder).clampLength(0, 0.708);
  pose.rightHand = target.add(shoulder);
  pose.rightGrip = grip;
}

/** Tuck the roll under the left arm to reach a latch, and turn the long
 * ends clear of jambs while winding through narrow corridors. */
export function cradle(roll: Group, pose: RiderPose, p: Player, leaves: Leaves,
  weight: number, tuck: number, sway: number) {
  const yaw = -p.yaw + 0.093 * (1 - tuck);
  const angle = lerp(-0.061 + sway * 0.62, -1.434, tuck);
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
  pose.leftHand = hand(lerp(-0.228, -0.061, tuck));
  pose.leftGrip = grip(weight);
  pose.rightHand = hand(0.255);
  pose.rightGrip = grip(weight * (1 - tuck));
}
