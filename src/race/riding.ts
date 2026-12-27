import { Group, Mesh, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';

import type { Beast } from '../drake/anatomy';
import { maskHead } from '../eyes';
import { presets, type RidingPose } from '../rider/pose';
import { saddleGrip, seatedTuck } from '../saddle';
import type { Mount } from '../scene/flock';
import { Batch, V, type Kit } from '../scene/kit';
import { clamp, ease, mix, PI } from '../sim/course';
import type { Flight } from '../sim/flight';
import { landingTime, motion, recoveryTime } from './recovery';
import type { RaceState } from './race';

type Dive = ReturnType<typeof motion>;

const sides = [-1, 1];
const lowGrips = sides.map(saddleGrip);
const gripY = 0.58, gripZ = 0.645, gripX = 0.219;

// Narrow leather loops rise from the saddle's existing pair of handles.
// The rider can lean through them, or lose a hand as the seat slips.
function grips(kit: Kit) {
  const group = new Group(), b = new Batch();
  for (const side of sides) {
    const x = (u: number) => side * (gripX + u);
    for (const k of sides) {
      const start = side * (0.193 + k * 0.071), end = x(k * 0.097);
      b.rod('brass', [start - 0.012, 0.29, 0.43], [start + 0.012, 0.29, 0.43], 0.029, 14);
      b.beam('timber', [start, 0.29, 0.43], [end, gripY, gripZ], 0.037, 0.024, 0.004, 0x704933);
      b.rod('brass', [end - 0.013, gripY, gripZ], [end + 0.013, gripY, gripZ], 0.026, 14);
    }
    b.rod('timber', [x(-0.099), gripY, gripZ], [x(0.099), gripY, gripZ], 0.021, 18, 0x593b2f);
    for (let i = -6; i <= 6; i++) {
      b.hoop('timber', [x(i * 0.014), gripY, gripZ], 0.021, 0.0016, [0, PI / 2, 0.06], 16, 4, 0x34231f);
    }
  }
  b.bake(kit, group);
  return group;
}

function eyeOffset(eyes: SkinnedMesh) {
  // Measure both corneas in bind space so the mounting pose, dragon
  // scale and a previous inspection pose cannot move the camera.
  eyes.geometry.computeBoundingBox();
  const middle = eyes.geometry.boundingBox!.getCenter(V());
  const head = eyes.skeleton.bones.findIndex(bone => bone.name === 'Head');
  return middle.applyMatrix4(eyes.bindMatrix).applyMatrix4(eyes.skeleton.boneInverses[head]);
}

export function racingPose(beast: Beast, f: Pick<Flight, 'pitch' | 'power'>, away: number, settled = 1) {
  // The nearest spines move with the chest. Settle it into the airstream
  // and absorb part of the upstroke before reaching with the neck.
  const { bones, core, neck, throat, atlas, head, tail } = beast;
  const weight = settled * (1 - away);
  const bow = (0.15 - 0.6 * bones[core].rotation.x) * weight;
  const reach = (0.25 + 0.057 * f.power + Math.max(0, -f.pitch) * 0.064) * weight;
  bones[core].rotation.x += bow;
  bones[neck].rotation.x += reach;
  bones[throat].rotation.x += reach * 0.21;
  // Keep the gaze and trailing tail aligned with the flight path.
  bones[atlas].rotation.x -= reach * 0.28;
  bones[head].rotation.x -= reach * 0.64 + bow * 0.62;
  bones[tail[0]].rotation.x -= bow * 0.8;
}

export class Riding {
  private readonly holder = new Group();
  private readonly loops: Group;
  private readonly seat: Group;
  private readonly body: Group;
  private readonly head: Object3D;
  private readonly eyes: Vector3;
  private readonly neck: Object3D;
  private readonly inverse = new Quaternion();
  private readonly rot = new Quaternion();
  private readonly fingers: Array<{
    knuckle: Object3D; tips: Object3D; thumb: Object3D; loosen: number;
  }>;
  private readonly pose: RidingPose = {
    bank: 0, stand: 0, tuck: 0, climb: 0, grip: 1, swing: 0,
    palms: [V(), V()], boots: [V(), V()]
  };

  constructor(private mount: Mount, kit: Kit) {
    this.seat = mount.tack!.seat;
    this.body = mount.rider!.group;
    this.neck = this.body.getObjectByName('Neck')!;
    this.head = this.body.getObjectByName('Head')!;
    this.eyes = eyeOffset(this.body.getObjectByName('Eyes') as SkinnedMesh);
    this.fingers = ['L', 'R'].map(side => ({
      knuckle: this.body.getObjectByName('Fingers' + side)!,
      tips: this.body.getObjectByName('Tips' + side)!,
      thumb: this.body.getObjectByName('Thumb' + side)!,
      loosen: 0
    }));
    this.loops = grips(kit);
    this.seat.add(this.loops, this.holder);
  }

  eye(out: Vector3, yaw: number, pitch: number) {
    // The neck and head share the turn. Past the shoulder the eyes
    // supply the last few degrees, with both hands still on the grips.
    const turn = clamp(yaw * 0.86, -2.35, 2.35);
    this.neck.rotateY(-turn * 0.41);
    this.neck.rotateX(pitch * 0.21);
    this.head.rotateY(-turn * 0.59);
    this.head.rotateX(pitch * 0.3);
    return this.head.localToWorld(out.copy(this.eyes));
  }

  place(s: RaceState, dive: Dive | undefined, dt: number, first: boolean, transfer = 1) {
    const { body, pose, mount, seat } = this;
    const { f, grip, brace, time } = s;
    if (body.parent !== this.holder) this.holder.add(body);
    maskHead(mount.rider!, first);
    const away = dive?.away ?? 0, hit = dive?.impact ?? 0;
    const turn = f.roll + 0.16 * s.gust;
    const stress = ease((0.56 - grip) / 0.56) *
      (1 - ease(((s.fall?.time ?? 0) - landingTime) / (recoveryTime - landingTime)));
    const lean = Math.tanh(turn * 5);
    const side = s.fall ? mix(lean, s.fall.side, ease(s.fall.time / 0.28)) : lean;
    const settled = ease(transfer);
    racingPose(mount.beast, f, away, settled);
    const shudder = stress * Math.sin(time * 12.2);
    const slip = 0.119 * side * stress;
    pose.tuck = (presets[f.index].body === 'm' ? 0.326 : 0.29) +
      0.112 * f.power + 0.142 * Math.max(0, -f.pitch) + 0.061 * brace + 0.26 * hit - 0.27 * away;
    pose.bank = clamp(turn * 0.89 - 0.81 * slip + 0.08 * shudder, -1.16, 1.16);
    if (settled < 1) {
      pose.tuck = mix(seatedTuck(f.index, f.power, f.pitch), pose.tuck, settled);
      pose.bank = mix(f.roll, pose.bank, settled);
    }
    pose.grip = 1;
    body.position.set(-slip, 0.137 - 0.934 + 0.009 * shudder - 0.061 * hit, -stress * 0.036);
    body.rotation.set(0, PI, 0);
    if (dive) {
      // The airborne rider is attached to the moving spine only as a
      // coordinate frame. Cancel its bank and pitch as the gap opens.
      seat.getWorldQuaternion(this.rot).invert();
      const lateral = V(Math.cos(f.yaw) * dive.lateral, dive.separation, Math.sin(f.yaw) * dive.lateral);
      body.position.add(lateral.applyQuaternion(this.rot));
      const loose = new Quaternion().setFromAxisAngle(V(0, 1, 0), -f.yaw);
      const hip = V(0, 0.934, 0);
      body.position.add(hip);
      body.quaternion.slerp(this.rot.multiply(loose), ease(away * 2.4));
      body.position.sub(hip.applyQuaternion(body.quaternion));
    }
    this.inverse.copy(body.quaternion).invert();
    for (let i = 0; i < 2; i++) {
      const sign = sides[i];
      const tremble = stress * (0.52 + 0.48 * side * sign) * (0.5 + 0.5 * Math.sin(7.6 * time + sign));
      this.fingers[i].loosen = mix(0.33 * tremble - 0.083 * brace, 0.55, ease(away * 15));
      const hand = pose.palms[i], boot = pose.boots[i];
      hand.set(-sign * (gripX + 0.066 * tremble), gripY + 0.075 * tremble, gripZ - 0.052 * tremble);
      if (transfer < 1) {
        // Plant one hand on a high loop before releasing the other.
        const reach = ease(2.2 * transfer - 1.2 * i);
        const lift = Math.sin(PI * reach);
        hand.lerp(lowGrips[i], 1 - reach);
        hand.y += 0.078 * lift;
        this.fingers[i].loosen += 0.46 * lift;
      }
      boot.set(-sign * 0.45, -0.411, -0.034);
      hand.sub(body.position).applyQuaternion(this.inverse);
      boot.sub(body.position).applyQuaternion(this.inverse);
      if (dive) {
        const air = ease(away * 17);
        hand.lerp(V(sign * 0.43, 1.45 + 0.14 * Math.sin(time * 9 + sign), -0.46 - 0.12 * away), air);
        boot.lerp(V(sign * 0.271, 0.218, mix(0.21 * sign, -0.43, away)), air);
      }
    }
    mount.rider!.update(dt, { riding: pose, wind: 1, strafe: turn, grip });
    for (let i = 0; i < 2; i++) {
      const { knuckle, tips, thumb, loosen } = this.fingers[i];
      knuckle.rotateZ(0.91 * sides[i] * loosen);
      tips.rotateZ(1.2 * sides[i] * loosen);
      thumb.rotateZ(0.54 * sides[i] * loosen);
    }
  }

  dispose() {
    this.seat.add(this.body);
    maskHead(this.mount.rider!, false);
    this.loops.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
    this.loops.removeFromParent();
    this.holder.removeFromParent();
  }
}

export function diving(s: RaceState) {
  const { f } = s;
  if (!s.fall) return { dragon: f, dive: undefined };
  const dive = motion(s.fall, f.clearance);
  const dragon: Flight = {
    ...f, y: f.y + dive.dip, pitch: f.pitch + dive.pitch,
    roll: f.roll + dive.roll, power: 1 - 0.84 * dive.away
  };
  return { dragon, dive };
}
