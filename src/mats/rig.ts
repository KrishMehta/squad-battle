import { Bone, Euler, Matrix4, Quaternion, SkinnedMesh, Vector3 } from 'three';

import type { Rider } from '../rider';
import { clamp, damp } from './match';

export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const angles = (x: number, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));
const fromTo = (a: Vector3, b: Vector3) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());

/** A cached frame relative to the soles. The two fighters can then solve
 * contact in either rig before the scene renders any skin or shadow. */
class Joint {
  readonly p = v();
  readonly q = new Quaternion();
  readonly bind: Vector3;
  private readonly previous = v();
  private readonly turn = new Quaternion();
  private steady = false;

  constructor(readonly bone: Bone, readonly parent?: Joint) {
    this.bind = bone.position.clone();
  }

  // An interrupted strike can change the target pose in one physics tick.
  // Limit the actual joint speed through the change. Keep the chain's
  // local bone lengths and reconstruct the eye and contacts parent first.
  settle(dt: number) {
    const { position, quaternion } = this.bone;
    if (this.steady && dt > 0) {
      if (!this.parent && this.previous.distanceTo(position) > dt * 1.74) {
        position.sub(this.previous).setLength(dt * 1.74).add(this.previous);
      }
      const speed = /^(Head|Neck)$/.test(this.bone.name) ? 5.3 :
        /^(Spine|Chest|Pelvis)$/.test(this.bone.name) ? 7.85 : 31;
      quaternion.copy(this.turn.rotateTowards(quaternion, speed * dt));
    }
    this.previous.copy(position);
    this.turn.copy(quaternion);
    this.steady = true;
    this.origin(position);
    this.q.copy(quaternion);
    if (this.parent) this.q.premultiply(this.parent.q);
  }

  origin(position = this.bind) {
    this.bone.position.copy(position);
    this.p.copy(position);
    if (this.parent) this.p.applyQuaternion(this.parent.q).add(this.parent.p);
    return this.p;
  }

  absolute(q: Quaternion, position = this.bind) {
    this.origin(position);
    this.q.copy(q);
    this.bone.quaternion.copy(q);
    if (this.parent) this.bone.quaternion.premultiply(this.parent.q.clone().invert());
  }

  local(x: number, y = 0, z = 0) {
    this.origin();
    this.bone.quaternion.setFromEuler(new Euler(x, y, z, 'YXZ'));
    this.q.copy(this.bone.quaternion);
    if (this.parent) this.q.premultiply(this.parent.q);
  }
}

/** Recover the elbow or knee from the requested endpoint and preferred
 * plane. Do not stretch the two long bones to reach a missed target. */
function hinge(start: Joint, middle: Joint, end: Joint, target: Vector3, pole: Vector3) {
  const a = middle.bind.length(), b = end.bind.length();
  const direction = target.clone().sub(start.origin());
  const d = clamp(direction.length(), Math.abs(a - b) + 0.006, a + b - 0.001);
  direction.normalize();
  const x = (d * d + a * a - b * b) / (2 * d);
  pole.addScaledVector(direction, -pole.dot(direction)).normalize();
  const upper = direction.clone().multiplyScalar(x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
  const lower = direction.multiplyScalar(d).sub(upper);
  return { upper: upper.normalize(), lower: lower.normalize() };
}

export class Rig {
  readonly joints: Record<string, Joint> = {};
  private readonly eyes: Vector3;
  private recoil = 0;

  closeFist?: (side: number, curl: number) => void;

  constructor(readonly rider: Rider) {
    const mesh = rider.group.getObjectByName('Eyes') as SkinnedMesh;
    mesh.geometry.computeBoundingBox();
    const head = mesh.skeleton.bones.findIndex(b => b.name === 'Head');
    this.eyes = mesh.geometry.boundingBox!.getCenter(v()).applyMatrix4(mesh.bindMatrix)
      .applyMatrix4(mesh.skeleton.boneInverses[head]);
    const register = (bone: Bone): Joint => {
      const parent = bone.parent instanceof Bone ? register(bone.parent) : undefined;
      return this.joints[bone.name] ??= new Joint(bone, parent);
    };
    for (const bone of mesh.skeleton.bones) register(bone);
  }

  absorb(value: number, dt: number) {
    this.recoil = dt > 0 ? damp(this.recoil, value, 19, dt) : value;
    return this.recoil;
  }

  settle(dt: number) {
    for (const joint of Object.values(this.joints)) joint.settle(dt);
  }

  eye(out: Vector3) {
    const head = this.joints.Head;
    return this.world(out.copy(this.eyes).applyQuaternion(head.q).add(head.p));
  }

  world(out: Vector3) {
    return out.applyQuaternion(this.rider.group.quaternion).add(this.rider.group.position);
  }

  contact(other: Rig, key: string, offset: Vector3) {
    return this.relative(other, offset.add(other.joints[key].p));
  }

  relative(other: Rig, position: Vector3) {
    const point = other.world(position);
    return point.sub(this.rider.group.position).applyQuaternion(this.rider.group.quaternion.clone().invert());
  }

  leg(s: number, ankle: Vector3, pole: Vector3, rotation: Quaternion, toe: number) {
    const k = s === 1 ? 'R' : 'L', b = this.joints;
    const thigh = b['Thigh' + k], calf = b['Calf' + k], foot = b['Boot' + k];
    const { upper, lower } = hinge(thigh, calf, foot, ankle, pole);
    const bend = fromTo(calf.bind, upper);
    thigh.absolute(bend);
    calf.absolute(fromTo(upper, lower).multiply(bend));
    foot.absolute(rotation);
    b['Toe' + k].local(toe);
  }

  hand(s: number, palm: Vector3, fingers: Vector3, pressure: Vector3, curl: number, pole: Vector3) {
    const k = s === 1 ? 'R' : 'L', b = this.joints;
    const shoulder = b['Shoulder' + k], arm = b['Upper' + k], fore = b['Fore' + k], hand = b['Palm' + k];

    const y = fingers.normalize().negate();
    const z = pressure.multiplyScalar(-s).cross(y).normalize();
    if (z.lengthSq() < 0.1) z.set(0, 0, 1);
    const x = y.clone().cross(z);
    const grip = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    const handQ = grip.clone().multiply(angles(0, 0, -s * 0.424));
    const wrist = palm.clone().sub(v(-0.019 * s, -0.087, 0.002).applyQuaternion(grip));

    shoulder.local(0, s * 0.22, s * 0.076);
    const advance = wrist.clone().sub(arm.origin());
    const extra = clamp(advance.length() - 0.54, 0, 0.072);
    if (extra) {
      advance.setLength(extra).applyQuaternion(b.Chest.q.clone().invert());
      shoulder.origin(shoulder.bind.clone().add(advance));
    }
    const { upper, lower } = hinge(arm, fore, hand, wrist, pole);
    const humerus = fromTo(fore.bind, upper);
    const forearm = fromTo(upper, lower).multiply(humerus);
    // Split forearm pronation over the sleeve, elbow and glove instead of
    // placing the whole twist at the seam of the wrist.
    const delta = handQ.clone().multiply(forearm.clone().invert());
    const dot = delta.x * lower.x + delta.y * lower.y + delta.z * lower.z;
    const twist = Math.atan2(dot * Math.sign(delta.w), Math.abs(delta.w)) * 2;
    const upperTwist = new Quaternion().setFromAxisAngle(upper, 0.17 * twist);
    const lowerTwist = new Quaternion().setFromAxisAngle(lower, 0.57 * twist);
    arm.absolute(humerus.premultiply(upperTwist));
    fore.absolute(forearm.premultiply(lowerTwist));
    hand.absolute(handQ);
    const lift = clamp((upper.y - 0.06) / 0.78);
    b['Yoke' + k].absolute(shoulder.q.clone().slerp(arm.q, 0.48 + 0.52 * lift));
    b['Scale' + k].absolute(shoulder.q.clone().slerp(arm.q, 0.74 + 0.26 * lift));
    b['Elbow' + k].absolute(arm.q.clone().slerp(fore.q, 0.5));
    b['Cuff' + k].absolute(fore.q.clone().slerp(hand.q, 0.5));
    this.closeFist?.(s, curl);
    b['Fingers' + k].local(0, 0, -1.339 * s * curl);
    b['Tips' + k].local(0, 0, -1.616 * s * curl);
    b['Thumb' + k].local(-0.25 * curl, 1.69 * s * curl, -0.84 * s * curl);
  }
}
