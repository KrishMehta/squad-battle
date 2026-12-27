import { Mesh } from 'three';

import type { Rider } from './rider';

// Shadow cameras see both the world and this layer. The player's camera
// sees only the world, so no head shaders or colour draws are needed at eye level.
export const HEAD_SHADOW_LAYER = 1;
const faces = new WeakMap<Rider, { mesh: Mesh; original: number }[]>();

export function maskHead(rider: Rider, first: boolean) {
  let parts = faces.get(rider);
  if (!parts) {
    parts = [];
    for (const name of ['Face', 'Eyes', 'Brow', 'Lashes', 'Hair']) {
      const mesh = rider.group.getObjectByName(name);
      if (mesh instanceof Mesh) parts.push({ mesh, original: mesh.layers.mask });
    }
    faces.set(rider, parts);
  }
  for (const { mesh, original } of parts) {
    if (first) mesh.layers.set(HEAD_SHADOW_LAYER);
    else mesh.layers.mask = original;
  }
}
