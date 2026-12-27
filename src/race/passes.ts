import * as T from 'three';

import type { Air } from '../scene/air';
import { random, type Kit } from '../scene/kit';
import { clamp, ease, TAU } from '../sim/course';
import { atmosphere, distantVertex, finish } from '../world/atmosphere';
import type { RaceTerrain } from './terrain';

// The original far-field terrain becomes a close wall in Needle Pass.
// Retain its baked solar exposure and snow, then project rock clefts on
// all three axes and restore the shaded valley floor at short distances.
const rock = /* glsl */ `
  ${atmosphere}
  uniform sampler2D radiance;
  uniform sampler2D flow;
  uniform sampler2D stone;
  uniform sampler2D schist;
  uniform sampler2D cleavage;
  varying vec2 vUv;
  varying vec3 vWorld;

  void main() {
    vec3 texel = texture2D(radiance, vUv).rgb;
    vec3 world = texel * texel * 1.65;
    vec2 uv = vec2(vUv.x*10.+vWorld.y*.0007, vWorld.y*.0052+dot(vWorld.xz,vec2(.0035,-.0012)));
    vec3 surface = texture2D(stone,uv).rgb;
    float snow = smoothstep(.28,.71,texel.b);
    float clefts = (surface.r-.5)*2.32+(surface.b-.5)*.57;
    world *= 1.+(1.-.78*snow)*clamp(clefts,-.58,.57);
    float nearEye = 1.-smoothstep(240.,900.,distance(vWorld,cameraPosition));
    vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (nearEye > .001) {
      vec3 weight = pow(abs(face),vec3(3.));
      weight /= dot(weight,vec3(1.));
      vec3 fold = texture2D(flow,vWorld.xz*.004+vWorld.y*.0023).rgb;
      vec3 plane = .019*vWorld + .15*(fold-.5);
      plane.y += .16*plane.x-.22*plane.z;
      vec3 flank = texture2D(stone,plane.xy).rgb*weight.z +
                   texture2D(stone,plane.zy+.18).rgb*weight.x +
                   texture2D(stone,plane.xz-.41).rgb*weight.y;
      vec2 detail = vec2(vWorld.z*.78+vWorld.x*.56, vWorld.y-.24*vWorld.z);
      vec3 grain = texture2D(stone,detail*vec2(.088,.11)+.093*flank.rg).rgb;
      vec2 fissure = detail * vec2(.024,.045) + .19*(fold.rg-.5) + .047*(grain.rg-.5);
      vec3 mineral = texture2D(schist, fissure).rgb;
      vec2 strike = texture2D(cleavage, fissure).rg-.5;
      float mica = clamp(.41+13.9*mineral.g+.74*strike.x-1.17*strike.y,.37,1.48);
      float light = clamp(1.+2.93*(flank.r-.5)+2.18*(grain.r-.5),.26,1.9);
      light *= mix(1., mica, .76 * (1.-smoothstep(130.,430.,distance(vWorld,cameraPosition))));
      float sunward = max(0.,dot(normalize(face+1.17*(grain-.5)),sun));
      vec3 vein = mix(vec3(.027,.034,.045),vec3(.065,.059,.051),fold.g);
      float moss = smoothstep(.35,.91,face.y*.8+fold.r*.53-.21);
      vein = mix(vein,vec3(.026,.041,.024),moss*(1.-snow));
      vec3 floorLight = vein*(vec3(.56,.67,.82)+beam*sunward*.79);
      float valley = 1.-smoothstep(1100.,1660.,length(vWorld.xz));
      vec3 crag = max(world, floorLight*mix(.34,1.17,valley));
      world = mix(world, crag*light, nearEye*(1.-.28*snow));
    }
    gl_FragColor = vec4(aerialPerspective(world, vWorld), 1.);
    ${finish}
  }
`;

function treeline(source: T.Mesh, land: RaceTerrain, sector: number) {
  const rand = random(724 + 11 * sector);
  const roots: number[] = [], trees: number[] = [];
  const bounds = new T.Box3();
  const p = new T.Vector3();
  for (let i = 0; i < 1860; i++) {
    const a = (rand() + sector) * TAU / 6;
    const radius = 1040 + rand() * 940;
    const centreX = radius * Math.sin(a), centreZ = -radius * Math.cos(a);
    if (land.root(centreX, centreZ) == null) continue;
    const grove = Math.sin(centreX * 0.047) * Math.cos(centreZ * 0.031) + 0.52 * Math.sin((centreZ + centreX) * 0.069);
    if (grove + rand() * 0.62 < 0.29) continue;
    const size = Math.floor(6 + 14 * rand());
    for (let j = 0; j < size; j++) {
      const theta = rand() * TAU, spacing = rand() * 32;
      const x = centreX + Math.sin(theta) * spacing;
      const z = centreZ + Math.cos(theta) * spacing;
      const y = land.root(x, z);
      if (y == null || rand() < ease((y - 160) / 93)) continue;
      const dx = land.earth(x + 6, z) - land.earth(x - 6, z);
      const dz = land.earth(x, z + 6) - land.earth(x, z - 6);
      if (Math.hypot(dx, dz) > 12) continue;
      roots.push(x, y - 1.29, z);
      const direct = clamp(0.43 - dx * 0.042 + dz * 0.031);
      trees.push(5.3 + 8.6 * rand(), Math.floor(rand() * 7.7), direct);
      bounds.expandByPoint(p.set(x, y, z));
    }
  }
  const geo = new T.InstancedBufferGeometry();
  geo.setIndex(source.geometry.index!.clone());
  geo.setAttribute('position', source.geometry.attributes.position.clone());
  geo.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 3));
  geo.setAttribute('tree', new T.InstancedBufferAttribute(new Float32Array(trees), 3));
  geo.instanceCount = roots.length / 3;
  geo.boundingSphere = bounds.expandByScalar(15).getBoundingSphere(new T.Sphere());
  const patch = new T.Mesh(geo, source.material);
  patch.name = 'Mountain firs ' + sector;
  patch.renderOrder = source.renderOrder;
  return patch;
}

function cloudBanks() {
  const rand = random(311);
  return Array.from({ length: 110 }, (_, i) => {
    const a = (i + rand()) * TAU / 110;
    const r = 1140 + 255 * rand();
    return { x: r * Math.sin(a), z: -r * Math.cos(a), y: -119 + 121 * rand(), size: 186 + 215 * rand(), id: i * 0.51 };
  });
}

export function buildPasses(scene: T.Scene, flow: T.Texture, land: RaceTerrain, kit: Kit) {
  const source = scene.getObjectByName('Fir, spruce and larch 5') as T.Mesh;
  const banks = cloudBanks();
  const layers = Array.from({ length: 6 }, (_, i) => {
    const mesh = scene.getObjectByName('High alpine ridgeline ' + i) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
    const original = mesh.material;
    // Share the radiance uniform itself so live quality changes still
    // replace the correct texture, even when the player is in this leg.
    mesh.material = new T.ShaderMaterial({
      uniforms: {
        ...original.uniforms, flow: { value: flow }, schist: { value: kit.mat.strata.map },
        cleavage: { value: kit.mat.strata.normalMap }
      },
      vertexShader: distantVertex, fragmentShader: rock
    });
    const patch = treeline(source, land, i);
    scene.add(patch);
    return { mesh, original, patch, count: patch.geometry.instanceCount };
  });
  return {
    draw(air: Air, camera: T.Camera, quality: number, time: number) {
      for (const { patch, count } of layers) {
        patch.geometry.instanceCount = quality === 0 ? Math.floor(count * 0.53) : count;
      }
      for (const bank of banks) {
        const d = camera.position.distanceTo(bank);
        if (d > 870 || d < 26) continue;
        const light = ease((d - 26) / 108) * ease((870 - d) / 320);
        const x = bank.x + 18 * Math.sin(0.16 * time + bank.id);
        air.plume.put(x, bank.y, bank.z, bank.size, bank.size * 0.33,
          0.36 * light, bank.id, 0.26, 0.36, 0.52);
      }
    },
    dispose() {
      for (const { mesh, original, patch } of layers) {
        mesh.material.dispose();
        mesh.material = original;
        patch.removeFromParent();
        patch.geometry.dispose();
      }
    }
  };
}
