import { MathUtils, Quaternion, Vector3, type Group, type Mesh, type MeshStandardMaterial } from 'three';

import type { Grasp } from '../rider/pose';
import { lerp } from './space';

const up = new Vector3(0, 1, 0);
const reverse = new Quaternion(0, 1, 0, 0);

export function paperDepth(x: number, y: number, clock: number) {
  const ripple = 0.004 * Math.sin(7 * x + y * 3 + 1.7 * clock) * (0.55 + y);
  return 0.033 * x * x + ripple;
}

// Align the thumb with the visible face and the fingers with the reverse.
export function holdEdge(paper: Mesh, rider: Quaternion, clock: number, side: number,
  lift: number, broad: boolean, target: Vector3, grip: Grasp) {
  const amount = MathUtils.smoothstep(lift, 0.5, 1);
  if (!amount) return;
  const { x: w, y: h, z: scale } = paper.scale;
  const local = rider.clone().invert().multiply(paper.quaternion);
  const facing = new Vector3(0, 0, 1).applyQuaternion(local).z;
  const face = facing < 0 ? -1 : 1;
  const hold = MathUtils.smoothstep(Math.abs(facing), 0.34, 0.6);

  // The thumb pad rests 22 mm in from the edge on the supplied glove.
  const x = side * face * (0.5 - Math.min(0.23, 0.022 / w));
  const y = (target.y + 0.022) / h;
  const z = paperDepth(x, y, clock) * scale;
  // Both uniform meshes share the skeleton, but the larger glove
  // extends further beyond the final joint.
  const pad = broad ? 0.022 : 0.009;
  const edge = new Vector3(side * face * (w / 2 + pad), target.y, z - (broad ? 0.0047 : 0.0053) * face);
  const hand = local.clone();
  if (face < 0) hand.multiply(reverse);
  const fingers = new Vector3(-side * 0.082, 0.414, -1).applyQuaternion(hand);
  const palm = new Vector3(-side, 0.028, 0).applyQuaternion(hand);
  const thumb = broad ? new Vector3(-0.296, 0.774, -0.192) : new Vector3(-0.566, 0.443, -0.104);
  let curl = 0.5;
  if (hold < 1 && side < 0) {
    grip.weight *= hold;
    edge.x -= 0.09 * face * (1 - hold);
  } else if (hold < 1) {
    // Support the lower edge while the page turns through the vertical.
    const pageUp = up.clone().applyQuaternion(local);
    const support = new Quaternion().setFromUnitVectors(up, pageUp).slerp(new Quaternion(), 0.84);
    const under = new Vector3(0.019, -0.018, 0.009).applyQuaternion(local.invert().multiply(support));
    under.y -= h / 2 + 0.011 * Math.min(0, pageUp.z);
    edge.lerp(under, 1 - hold);
    edge.y -= 0.022 * Math.sin(hold * Math.PI);
    fingers.lerp(new Vector3(-0.79, -0.085, -1).applyQuaternion(support), 1 - hold);
    palm.lerp(up.clone().applyQuaternion(support), 1 - hold);
    thumb.lerp(new Vector3(-0.075, 0.112, -0.18), 1 - hold);
    curl = lerp(0.152, curl, hold);
  }
  target.lerp(edge, amount);
  grip.thumb ??= [-0.28 * grip.curl, 0.21 * grip.curl, -0.54 * grip.curl];
  for (let i = 0; i < 3; i++) {
    grip.fingers[i] = lerp(grip.fingers[i], fingers.getComponent(i), amount);
    grip.palm[i] = lerp(grip.palm[i], palm.getComponent(i), amount);
    grip.thumb[i] = lerp(grip.thumb[i], thumb.getComponent(i), amount);
  }
  grip.curl = lerp(grip.curl, curl, amount);
}

// The nearby leather blocks light on both sides of the translucent sheet.
// Follow each thumb and the curled fingers in the animated skeleton.
export function gloveShadows(rider: Group, ...materials: MeshStandardMaterial[]) {
  const pads = [-1, 1].flatMap(side => {
    const key = side > 0 ? 'R' : 'L';
    const thumb = rider.getObjectByName('Thumb' + key)!;
    const tips = rider.getObjectByName('Tips' + key)!;
    return [
      { bone: thumb, local: new Vector3(-side * 0.024, -0.05, -0.024) },
      { bone: thumb, local: new Vector3(-side * 0.016, -0.019, -0.009) },
      { bone: tips, local: new Vector3(-side * 0.006, -0.033, -0.006) }
    ];
  });
  const joints = pads.map(() => new Vector3());
  for (const material of materials) {
    material.customProgramCacheKey = () => 'held-vellum';
    material.onBeforeCompile = shader => {
      shader.uniforms.glove = { value: joints };
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
        #include <common>
        uniform vec3 glove[6];
        vec3 deltaToPaper(vec3 p) {
          return (viewMatrix * vec4(p, 1.)).xyz + vViewPosition;
        }
        float contact(vec3 pad, vec3 root, vec3 fingers) {
          vec3 a = deltaToPaper(pad), ab = deltaToPaper(root) - a;
          vec3 closest = a + ab * clamp(-dot(a, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
          vec3 back = deltaToPaper(fingers);
          return .63 * exp2(-2270. * dot(closest, closest)) + .27 * exp2(-813. * dot(back, back));
        }
      `).replace('#include <opaque_fragment>', `
        float cover = max(contact(glove[0], glove[1], glove[2]), contact(glove[3], glove[4], glove[5]));
        outgoingLight *= 1. - cover * vec3(.94, .985, 1.);
        #include <opaque_fragment>
      `);
    };
  }
  return () => {
    for (const [i, { bone, local }] of pads.entries()) bone.localToWorld(joints[i].copy(local));
  };
}
