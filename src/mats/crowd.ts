import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as T from 'three';

import { createRider, type Rider } from '../rider';
import { random } from '../scene/kit';
import { clamp, damp, radius, riderFor, wrap, type Match } from './match';
import { Rig } from './rig';
import { watch } from './spectator';
import { atlas, materials, spectatorMesh } from './terraces';

const squad = [2, 1, 0, 3, 10];
const models = [1, 7, 6, 5, 9, 2];

function seats() {
  const rng = random(37662);
  const cast = models.map(() => [] as { x: number; y: number; z: number }[]);
  let prev = -1;
  function fill(x: number, y: number, z: number) {
    let pick = Math.floor(models.length * rng());
    if (pick === prev) pick = (pick + 1) % models.length;
    prev = pick;
    cast[pick].push({ x, y, z });
  }
  for (let i = 3; i <= 47; i++) {
    if ([10, 11, 19, 25, 26, 35, 36, 44].includes(i)) continue;
    const a = i / 50 * 2 * Math.PI;
    const r = 5.91 + 0.51 * rng();
    fill(r * Math.sin(a), 0, r * Math.cos(a));
  }
  for (const sign of [-1, 1]) {
    for (const tier of [0, 1, 2]) {
      const out = 0.72 * (tier - 1);
      const y = 0.448 + 0.34 * tier;
      for (let j = 0; j < 15; j++) {
        if (rng() < 0.21) continue;
        fill(sign * (9.55 + out + (rng() - 0.5) * 0.14), y, (j - 7) * 0.786 + (rng() - 0.5) * 0.15);
      }
      for (const end of [-1, 1]) {
        for (let j = 0; j < 8; j++) {
          if (rng() < 0.29) continue;
          fill(7.25 * sign + (j - 3.5) * 0.813 + (rng() - 0.5) * 0.14, y, end * (8.47 + out));
        }
      }
    }
  }
  return cast;
}

function footing(places: { x: number; y: number; z: number }[]) {
  const geo = new T.PlaneGeometry(0.85, 0.67).rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 st;
      void main(){
        st = uv-.5;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      void main(){
        gl_FragColor=vec4(.016,.012,.01,.64*(1.-smoothstep(.07,.49,length(st))));
        #include <colorspace_fragment>
      }`
  });
  const patch = new T.InstancedMesh(geo, mat, places.length);
  const m = new T.Matrix4();
  for (const [i, p] of places.entries()) patch.setMatrixAt(i, m.makeTranslation(p.x, p.y + 0.005, p.z));
  return patch;
}

export async function fillGym(scene: T.Scene, quality: number) {
  const audience = new T.Group();
  audience.name = 'The four wings';
  const ordered = [...squad, ...models];
  const loaded = await Promise.allSettled(ordered.map(i => createRider(i, true)));
  const missing = loaded.find(r => r.status === 'rejected');
  if (missing) {
    for (const r of loaded) if (r.status === 'fulfilled') r.value.dispose();
    throw missing.reason;
  }
  const rigs = loaded.map(r => new Rig((r as PromiseFulfilledResult<Rider>).value));
  const named = rigs.slice(0, squad.length);
  const extras = rigs.slice(squad.length);
  await MeshoptSimplifier.ready;
  const map = atlas(extras, quality);
  const { cloth, shadow, impulse } = materials(map);
  const rng = random(8494);
  const places = seats();
  const temp = new T.Object3D();
  const tiers = places.flatMap((area, row) => [true, false].map(front => {
    const group = area.filter(p => (p.y === 0) === front);
    const geo = spectatorMesh(extras[row], row, front ? quality : -1);
    const seed = new Float32Array(group.length * 4);
    for (const [i] of group.entries()) seed.set([rng() * 16, rng(), rng(), row % 3 ? 0 : 1], i * 4);
    const seats = new T.InstancedBufferAttribute(seed.slice(), 4);
    geo.setAttribute('seat', seats);
    const mesh = new T.InstancedMesh(geo, cloth, group.length);
    mesh.castShadow = front && quality > 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = shadow;
    mesh.name = 'Spectators ' + row;
    const actors = group.map(({ x, y, z }, i) => {
      const jitter = (rng() - 0.5) * 0.29;
      const height = 0.918 + 0.211 * rng();
      const width = 0.883 + 0.208 * rng();
      temp.scale.set(width, height, width);
      temp.position.set(x, y, z);
      temp.rotation.y = Math.atan2(x, z) + jitter;
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      return { x, y, z, jitter, height, width, angle: temp.rotation.y };
    });
    audience.add(mesh);
    return { mesh, actors, front, seed, seats };
  }));
  const front = named.map(({ rider }, i) => {
    const a = (i - 2) * 2 * Math.PI / 50;
    const x = 6.14 * Math.sin(a);
    const z = 6.14 * Math.cos(a);
    rider.group.position.set(x, 0, z);
    rider.group.rotation.y = a;
    audience.add(rider.group);
    return { x, y: 0, z, angle: a };
  });
  const patches = footing([...places.flat(), ...front]);
  audience.add(patches);
  scene.add(audience);
  for (const extra of extras) extra.rider.dispose();

  let energy = 0.22;
  const frustum = new T.Frustum();
  const sphere = new T.Sphere(undefined, 1.25);
  const vp = new T.Matrix4();
  return {
    update(s: Match, dt: number, level: number, camera: T.PerspectiveCamera) {
      const [us, them] = s.players;
      const x = 0.5 * (us.x + them.x), z = 0.5 * (us.z + them.z);
      const rim = clamp((Math.max(radius(us), radius(them)) - 3.25) * 0.72);
      const t = s.elapsed;
      const cheer = s.phase === 'award' || s.phase === 'rise';
      const noise = cheer ? Math.max(0.69, s.crowd) : s.crowd + 0.204 * rim;
      energy = damp(energy, noise, noise > energy ? 7.1 : 2.7, dt);
      impulse.set(t, energy);
      // The crowd by the chalk always casts into the ring. The higher
      // tiers draw only seats in view, independent of the fight logic.
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { actors, mesh, front, seed, seats } of tiers) {
        mesh.castShadow = front && level > 0;
        let visible = 0;
        for (const [i, actor] of actors.entries()) {
          const target = Math.atan2(actor.x - x, actor.z - z) + actor.jitter;
          actor.angle += wrap(target - actor.angle) * (1 - Math.exp(-3.7 * dt));
          sphere.center.set(actor.x, actor.y + 1.08, actor.z);
          if (!mesh.castShadow && !frustum.intersectsSphere(sphere)) continue;
          temp.position.set(actor.x, actor.y, actor.z);
          temp.scale.set(actor.width, actor.height, actor.width);
          temp.rotation.y = actor.angle;
          temp.updateMatrix();
          const k = 4 * i;
          seats.setXYZW(visible, seed[k], seed[k + 1], seed[k + 2], seed[k + 3]);
          mesh.setMatrixAt(visible++, temp.matrix);
        }
        mesh.count = visible;
        mesh.visible = visible > 0;
        mesh.instanceMatrix.needsUpdate = true;
        seats.needsUpdate = true;
      }

      const victory = cheer && s.leader === 0;
      for (const [i, rig] of named.entries()) {
        const { rider } = rig;
        rider.group.visible = riderFor(s) !== squad[i];
        if (!rider.group.visible) continue;
        const pos = front[i];
        const heading = Math.atan2(pos.x - x, pos.z - z);
        const glance = wrap(pos.angle - heading);
        pos.angle -= glance * (1 - Math.exp(-dt * 1.51));
        rider.group.rotation.y = pos.angle;
        const phase = t * 2.19 + i * 8.7;
        const action = victory ? 1 : (cheer ? 0.21 : clamp((energy - 0.23) * 1.41));
        rider.update(dt, { state: victory ? 'win' : 'idle', wind: 0.16 });
        watch(rig, i, clamp(0.057 + action * (0.69 + 0.28 * Math.sin(phase * 4.1))), phase, glance);
      }
    },
    dispose() {
      audience.removeFromParent();
      for (const rig of named) rig.rider.dispose();
      for (const { mesh } of tiers) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      patches.geometry.dispose();
      patches.material.dispose();
      patches.dispose();
      map.dispose();
      shadow.dispose();
      cloth.dispose();
      audience.clear();
    }
  };
}
