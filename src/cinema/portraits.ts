import { MathUtils, Vector3 } from 'three';

import type { Chase } from '../scene/chase';
import type { Flock } from '../scene/flock';
import { inspect, type Inspection } from '../scene/inspect';
import { clamp, mix, type Point } from '../sim/course';
import type { Flight } from '../sim/flight';

const centre = new Vector3(), head = new Vector3();

// Fit the active model above the controls on an upright phone. Adjust the
// principal point as well as both focal lengths to keep the face undistorted.
function lift(lens: Chase, amount: number) {
  if (!amount) return;
  const camera = lens.camera;
  const m = camera.projectionMatrix.elements;
  const scale = 1 - amount;
  m[0] *= scale;
  m[5] *= scale;
  m[8] *= scale;
  m[9] = m[9] * scale - amount;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function exhibit(shot: Inspection, f: Flight, look: Point, lens: Chase, flock: Flock,
  t: number, dt: number) {
  const aspect = lens.camera.aspect;
  const upright = 1 - MathUtils.smoothstep(aspect, 0.88, 1.21);
  if (shot.exhibit === 'portrait' || shot.exhibit === 'rider') {
    const zoom = inspect(shot, f, t, dt, lens, flock, look);
    lift(lens, upright * (0.48 - 0.24 * MathUtils.smoothstep(zoom, 0.52, 0.99)));
    return 0.18 + 0.82 * zoom;
  }

  const young = shot.exhibit === 'companion';
  const mount = young ? flock.companion : flock.hero;
  flock.hero.root.visible = !young;
  flock.companion.root.visible = young;
  const p = { ...f, pitch: 0.03, roll: 0.048 * Math.sin(t * 0.6), yaw: Math.PI };
  mount.place(p);
  mount.pose(dt, p, t, t * (young ? 4.1 : 2.15), 0.31);
  // Pull back as the orbit reaches the leading edge of the wings. At
  // full magnification a fixed head orbit would pass through the spine.
  const angle = 0.92 + look.x;
  const front = MathUtils.smoothstep(Math.cos(angle), 0.05, 0.63);
  const magnification = clamp((shot.close ? 0.955 : 0.14) - look.z * 0.86);
  const zoom = magnification * mix(0.46, 1, front);
  const distance = mount.scale * (6.61 + 37 * (1 - zoom) ** 1.36);
  mount.beast.bones[mount.beast.head].getWorldPosition(head);
  centre.copy(f).lerp(head, 0.19 + 0.84 * zoom ** 2);
  centre.y += 0.31 * mount.scale;
  const pitch = clamp(0.17 + look.y, -0.77, 1.18);
  const shift = mix(mix(0.36, 0.46, zoom), 0.2 * zoom * Math.sin(angle), upright);
  lens.orbit(centre, angle, pitch, distance, shift, 53 - 12 * (magnification - zoom));
  lift(lens, 0.51 * upright);
  return 0;
}
