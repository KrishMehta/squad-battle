import { Bone, Matrix4, Quaternion, Vector3, type SkinnedMesh } from 'three';

import { smooth } from './match';

type Point = [number, number, number];
type Profile = [Point, Point, Point, Point];

// Millimetres in the supplied hand's rest frame. Each line runs from a
// knuckle through the two smaller joints to the pad. The thumb opposes
// the fingers, then folds across the outside of the index and middle.
const rest: Profile[] = [
  [[-11, 92, -23], [-20, 131, -23], [-32, 153, -22], [-42, 173, -20]],
  [[-9, 94, -1], [-20, 136, -1], [-31, 160, 0], [-41, 185, 1]],
  [[-9, 91, 20], [-17, 128, 20], [-29, 151, 21], [-36, 172, 23]],
  [[-12, 81, 39], [-21, 110, 39], [-30, 124, 39], [-34, 140, 39]],
  [[-11, 19, -18], [-30, 58, -46], [-47, 77, -58], [-63, 96, -71]]
];
const closed: Profile[] = [
  [[-11, 92, -23], [-50, 83, -22], [-46, 58, -22], [-24, 61, -22]],
  [[-9, 94, -1], [-51, 83, -1], [-47, 57, -1], [-21, 60, -1]],
  [[-9, 91, 20], [-45, 79, 19], [-42, 54, 19], [-20, 57, 19]],
  [[-12, 81, 39], [-40, 70, 37], [-36, 54, 37], [-20, 57, 37]],
  [[-11, 19, -18], [-44, 51, -39], [-64, 65, -20], [-61, 66, 7]]
];

export function fitFists(mesh: SkinnedMesh, kit: SkinnedMesh | undefined, small: boolean) {
  // The fitted Uniform belongs to this fighter. Bone inverses, however,
  // can still be shared with the crowd and the other competition stages.
  const skeleton = mesh.skeleton;
  skeleton.boneInverses = skeleton.boneInverses.slice();
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const unit = (small ? 0.906 : 1) * 0.001;
  const axis = new Vector3(0, 0, 1);

  function fit(side: number) {
    const suffix = side > 0 ? 'R' : 'L';
    const index = (name: string) => skeleton.bones.findIndex(b => b.name === name + suffix);
    const palm = index('Palm'), thumb = index('Thumb');
    const inverse = skeleton.boneInverses[palm];
    const offset = ([x, y, z]: Point) => new Vector3(x * side, -y, z).multiplyScalar(unit)
      .applyAxisAngle(axis, side * 0.424);
    const joints: { bone: Bone; turn: Quaternion }[] = [];
    const first = skeleton.bones.length;
    for (const [digit, line] of rest.entries()) {
      let parent = skeleton.bones[palm];
      let previous = new Quaternion();
      const source = line.map(offset), target = closed[digit].map(offset);
      for (let j = 0; j < 3; j++) {
        const bone = new Bone();
        bone.name = 'Grip' + digit + j + suffix;
        const point = source[j];
        bone.position.copy(point);
        if (j) bone.position.sub(source[j - 1]);
        parent.add(bone);
        parent = bone;
        const frame = new Quaternion().setFromUnitVectors(
          source[j + 1].clone().sub(point).normalize(),
          target[j + 1].clone().sub(target[j]).normalize()
        );
        if (digit === 4 && j > 0) {
          // Opposition also rolls the thumbnail away from the palm.
          const length = target[j + 1].clone().sub(target[j]).normalize();
          frame.premultiply(new Quaternion().setFromAxisAngle(length, -side * (j === 1 ? 0.18 : 0.39)));
        }
        const turn = previous.invert().multiply(frame);
        previous = frame;
        joints.push({ bone, turn });
        skeleton.bones.push(bone);
        skeleton.boneInverses.push(new Matrix4().makeTranslation(-point.x, -point.y, -point.z).multiply(inverse));
      }
    }
    // The source stores normalised bytes. Rounding influences separately
    // can lose a 255th of the character's entire world translation.
    const byte = (weight: number) => Math.round(weight * 255) / 255;
    const weights = (i: number, a: number, b: number, c: number) => {
      const one = byte(a), two = byte(a + b), three = byte(a + b + c);
      skinWeight.setXYZW(i, one, two - one, three - two, 1 - three);
    };
    const v = new Vector3();
    const fore = index('Fore'), cuff = index('Cuff');
    // The palm and the rolled sleeve share an irregular wrist edge. Use
    // one bend across the two meshes so twisting cannot open a seam.
    const rim = new Map<string, number>();
    const crossed: number[] = [];
    const wrist = (surface: SkinnedMesh) => {
      const { position, skinIndex, skinWeight } = surface.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (position.getX(i) * side < 0.32) continue;
        v.fromBufferAttribute(position, i).applyMatrix4(inverse).applyAxisAngle(axis, -side * 0.424);
        let y = -v.y / unit;
        if (y < -79 || y > 12) continue;
        if (y > -34 && y < -10) {
          const key = [position.getX(i), position.getY(i), position.getZ(i)].join('/');
          const u = v.x * side / unit, z = v.z / unit;
          // On the larger cut the two points beneath the little finger
          // appear in reverse order on the sleeve, leaving a triangular hole.
          if (surface === mesh) {
            rim.set(key, i);
            if (!small && u > -10 && u < -6 && z > 20 && y < -14) crossed.push(i);
          } else {
            let at = rim.get(key);
            if (at !== undefined) {
              if (crossed.length === 2 && crossed.includes(at)) at = crossed[1 - crossed.indexOf(at)];
              for (const name of ['position', 'normal', 'color']) {
                const attr = mesh.geometry.attributes[name];
                surface.geometry.attributes[name].setXYZ(i, attr.getX(at), attr.getY(at), attr.getZ(at));
              }
              y = -v.fromBufferAttribute(position, i).applyMatrix4(inverse).applyAxisAngle(axis, -side * 0.424).y / unit;
            } else if (!small && z > 26 && u > -11 && u < -2) {
              // Ease the following ring back towards the forearm.
              y = -35;
              v.y = -y * unit;
              v.applyAxisAngle(axis, side * 0.424).applyMatrix4(inverse.clone().invert());
              position.setXYZ(i, v.x, v.y, v.z);
            }
          }
        }
        const pastArm = smooth((y + 79) / 53), pastWrist = smooth((y + 26) / 38);
        skinIndex.setXYZW(i, fore, cuff, palm, 0);
        skinWeight.setXYZW(i, 1 - pastArm, pastArm - pastWrist, pastWrist, 0);
      }
    };
    if (kit) {
      wrist(mesh);
      wrist(kit);
    }
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) * side < 0.32) continue;
      v.fromBufferAttribute(position, i).applyMatrix4(inverse).applyAxisAngle(axis, -side * 0.424);
      const x = v.x * side / unit, y = -v.y / unit, z = v.z / unit;
      if (y < 12) continue;
      let pad = 0;
      for (let j = 0; j < 4; j++) {
        if (skinIndex.getComponent(i, j) === thumb) pad += skinWeight.getComponent(i, j);
      }
      if (!pad && y < 64) continue;
      const digit = pad ? 4 : z < -11.2 ? 0 : z < 10 ? 1 : z < 30 ? 2 : 3;
      const chain = first + 3 * digit;
      const [base, mid, end] = rest[digit];
      const t = pad ? -0.53 * x + 0.67 * y - 0.53 * z : y;
      if (kit && pad) {
        const nail = smooth((-z - 71) / 3) * smooth((t - 120) / 9);
        const colour = mesh.geometry.attributes.color;
        colour.setXYZ(i, Math.min(1, colour.getX(i) * (1 + 0.14 * nail)),
          colour.getY(i) * (1 + 0.18 * nail), colour.getZ(i) * (1 + 0.15 * nail));
      }
      if (kit && !pad) {
        // Warmer skin over the compressed knuckles and soft occlusion
        // on the small creases where the pads meet the palm.
        const colour = mesh.geometry.attributes.color;
        const bump = (p: Point) => smooth(1 - Math.hypot((t - p[1]) / 13, (z - p[2]) / 12)) * smooth((x - p[0]) / 9);
        const flush = bump(base) + bump(mid);
        const shade = 1 - 0.24 * smooth((t - end[1] + 5) / 22);
        colour.setXYZ(i, Math.min(1, colour.getX(i) * (1 + 0.045 * flush) * shade),
          colour.getY(i) * (1 - 0.13 * flush) * shade, colour.getZ(i) * (1 - 0.12 * flush) * shade);
      }
      const whole = pad || smooth((t - base[1] + 17) / 34);
      const distal = smooth((t - (pad ? 107 : end[1]) + 8) / 16);
      const middle = smooth((t - (pad ? 79 : mid[1]) + 10) / 20);
      // At the webs each pair of knuckles still shares a continuous
      // surface. Blend their two rotations before the fingers separate.
      if (!pad && t < 106) {
        const edge = z < 0 ? -11.2 : z < 20 ? 10 : 30;
        const blend = 0.5 * smooth(1 - Math.abs(z - edge) / 8) * smooth((106 - t) / 14);
        if (blend > 0) {
          const adjacent = digit + (z < edge ? 1 : -1);
          const share = blend * smooth((t - rest[adjacent][0][1] + 17) / 34);
          const own = whole * (1 - blend);
          skinIndex.setXYZW(i, palm, chain, chain + 1, first + 3 * adjacent);
          weights(i, 1 - own - share, own * (1 - middle), own * middle);
          continue;
        }
      }
      skinIndex.setXYZW(i, palm, chain, chain + 1, chain + 2);
      weights(i, 1 - whole, whole * (1 - middle), whole * (middle - distal));
    }
    let last = -1;
    return (curl: number) => {
      if (curl === last) return;
      last = curl;
      for (const { bone, turn } of joints) bone.quaternion.identity().slerp(turn, curl);
    };
  }
  const left = fit(-1), right = fit(1);
  skeleton.init();
  return (side: number, curl: number) => (side > 0 ? right : left)(curl);
}
