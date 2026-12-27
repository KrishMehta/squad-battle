import { Mesh, MeshBasicMaterial, type Material } from 'three';

import type { Rider } from './rider';

// Keep the same animated meshes in the shadow pass. Layers alone would
// remove the silhouette when Three builds the shadow list from this view.
const invisible = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const faces = new WeakMap<Rider, { mesh: Mesh; original: Material | Material[] }[]>();

export function maskHead(rider: Rider, first: boolean) {
  let parts = faces.get(rider);
  if (!parts) {
    parts = [];
    for (const name of ['Face', 'Eyes', 'Brow', 'Lashes', 'Hair']) {
      const mesh = rider.group.getObjectByName(name);
      if (mesh instanceof Mesh) parts.push({ mesh, original: mesh.material });
    }
    faces.set(rider, parts);
  }
  for (const { mesh, original } of parts) mesh.material = first ? invisible : original;
}
