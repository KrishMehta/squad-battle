import * as T from 'three';

import type { Air } from '../scene/air';
import { Batch, random, type Kit, type XYZ } from '../scene/kit';
import { mix, PI, TAU, type Point } from '../sim/course';
import { atmosphere } from '../world/atmosphere';
import { soffit, span, type RaceTerrain } from './terrain';

type Watch = RaceTerrain['foundations'][number];
const stone = 0xbfc8d1, trim = 0xe4deda, slate = 0x68758d, shade = 0x383b40;
const sides = [-1, 1];
const around = (a: number, r: number, y: number): XYZ => [r * Math.sin(a), y, r * Math.cos(a)];

// The granite swatch is laid in courses. Tile the blocks at wall scale,
// then weather them continuously across windows, buttresses and corners.
function masonry(kit: Kit, weather: T.IUniform) {
  const material = kit.mat.granite.clone();
  material.normalScale.setScalar(0.51);
  material.customProgramCacheKey = () => 'watch-masonry';
  material.onBeforeCompile = shader => {
    shader.uniforms.weatherTime = weather;
    shader.uniforms.night = { value: 0 };
    shader.uniforms.wear = { value: kit.mat.stone.map };
    shader.fragmentShader = atmosphere + 'uniform sampler2D wear;\n' + shader.fragmentShader
      .replace('#include <fog_fragment>', '')
      .replace('#include <map_fragment>', `
        vec3 positionW = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 blocks = texture2D(map, vMapUv).rgb;
        vec2 runoff = vec2(positionW.x + .72 * positionW.z, positionW.y);
        vec3 stain = texture2D(wear, runoff*vec2(.037, .019)).rgb;
        vec3 granite = mix(blocks, vec3(dot(blocks, vec3(.31,.53,.16))), .62);
        diffuseColor.rgb *= granite * clamp(.56 + 2.9*stain.g, .6, 1.39) * vec3(.92,.95,1.03);
      `)
      .replace('#include <opaque_fragment>', `
        outgoingLight = aerialPerspective(outgoingLight, positionW);
        #include <opaque_fragment>
      `);
  };
  return material;
}

function lay(batch: Batch) {
  const tiles = batch.streams.get('stone');
  if (!tiles) return;
  for (let i = 0; i < tiles.uv.length; i += 2) {
    tiles.uv[i] *= 0.28;
    tiles.uv[i + 1] *= 0.43;
  }
}

function windowShape() {
  const shape = new T.Shape();
  shape.moveTo(-0.53, -1.7);
  shape.lineTo(0.53, -1.7);
  shape.lineTo(0.53, 1.12);
  shape.quadraticCurveTo(0.53, 1.52, 0, 1.92);
  shape.quadraticCurveTo(-0.53, 1.52, -0.53, 1.12);
  shape.closePath();
  return new T.ShapeGeometry(shape, 3);
}
const lancet = windowShape();

function slit(detail: Batch, a: number, face: number, h: number, lit: boolean) {
  const local = (u: number, v: number, w: number): XYZ => {
    const p = around(a, face + w, h + v);
    return [p[0] + u * Math.cos(a), p[1], p[2] - u * Math.sin(a)];
  };
  detail.put(lancet, 'dark', local(0, 0, 0.12), [1, 1, 1], [0, a, 0], shade);
  if (lit) {
    detail.put(lancet, 'ember', local(0, 0, 0.15), [0.74, 0.91, 1], [0, a, 0]);
    detail.box('dark', local(0, 0, 0.18), [0.092, 3.3, 0.12], 0, shade, [0, a, 0]);
    detail.box('dark', local(0, 0.34, 0.18), [0.91, 0.14, 0.12], 0, shade, [0, a, 0]);
  }
  for (const sign of sides) {
    detail.box('stone', local(sign * 0.59, -0.21, 0.16), [0.19, 2.96, 0.43], 0, trim, [0, a, 0]);
    detail.beam('stone', local(sign * 0.6, 1.18, 0.16), local(0, 1.96, 0.16), 0.24, 0.35, 0, trim);
  }
  detail.box('stone', local(0, -1.78, 0.17), [1.67, 0.28, 0.7], 0, trim, [0, a, 0]);
}

// Six broken strata descend from the watch to the local ground. Leave
// the summit just wide enough for the masonry and its buttresses.
function crag(batch: Batch, watch: Watch, seed: number) {
  const rand = random(seed), positions: number[] = [], faces: number[] = [];
  const rings = 11, corners = 29;
  const ridge = Array.from({ length: corners }, () => 0.17 + rand() * 0.29);
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < corners; i++) {
      const theta = (i + rand() * 0.24) * TAU / corners;
      const u = (j + (j === 0 || j === rings ? 0 : 0.36 * rand())) / rings;
      const rim = 1 - Math.min(1, u * 3.2) * ridge[i] * (0.52 + 0.48 * rand());
      const r = mix(watch.lip, watch.foot, u) * rim;
      const h = mix(watch.ledge, watch.base, u) - watch.y;
      positions.push(...around(theta, r, h - 0.77 * rand()));
      if (j === 0) continue;
      const a = (j - 1) * corners + i, b = (j - 1) * corners + (i + 1) % corners;
      faces.push(a, a + corners, b, b, a + corners, b + corners);
    }
  }
  for (let i = 1; i < corners - 1; i++) faces.push(0, i, i + 1);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(faces);
  const rock = geo.toNonIndexed();
  rock.computeVertexNormals();
  batch.put(rock, 'strata');
  rock.dispose();
  geo.dispose();
}

function tower(watch: Watch, index: number, shell: Batch, detail: Batch, fires: Point[]) {
  const { radius, x, y, z } = watch;
  const bridge = z === span.z;
  const crenellated = !bridge && (index % 5 === 2 || index === 4);
  const belfry = !crenellated && !bridge && (index === 0 || index % 3 === 0);
  const eave = crenellated ? -1.2 : belfry ? -7.5 : -15.4;
  const wall = belfry ? eave - 6.4 : eave;
  const bottom = watch.ledge - watch.y;
  const r = radius - 1.24;
  const merlons = bridge ? 16 : 12;
  const face = r * Math.cos(PI / merlons);
  crag(shell, watch, 92 + index * 301);
  shell.rod('stone', [0, bottom - 3, 0], [0, wall, 0], r, merlons, stone);
  shell.rod('stone', [0, bottom - 1.4, 0], [0, bottom + 1.6, 0], radius, merlons, trim, 0.93);
  shell.rod('stone', [0, wall - 1.6, 0], [0, wall, 0], r, merlons, trim, (radius - 0.28) / r);
  for (let floor = wall - 9.2; floor > bottom + 3; floor -= 11.2) {
    detail.rod('stone', [0, floor - 0.4, 0], [0, floor, 0], r + 0.31, merlons, trim);
  }
  for (let i = 0; i < merlons; i++) {
    const a = TAU * (i + 0.5) / merlons;
    const theta = TAU * i / merlons;
    const buttress = (i % 2 === 1 || bridge) && wall - bottom > 9;
    if (buttress) {
      const height = wall - bottom - 2;
      shell.box('stone', around(theta, r - 0.2, bottom + 0.5 * height),
        [1.36, height, 1.74], 0, 0xc6c5c7, [0, theta, 0], [0.6, height * 0.42]);
      detail.box('stone', around(theta, r + 0.21, wall - 2.25),
        [1.6, 0.68, 1.34], 0, trim, [0, theta, 0]);
    }
    for (let h = wall - 5.46, row = 0; h > bottom + 3; h -= 11.2, row++) {
      const lit = (i + 3 * row + index) % 7 === 2;
      slit(detail, a, face, h, lit);
    }
    if (belfry) {
      shell.rod('stone', around(theta, r - 0.46, wall), around(theta, r - 0.46, eave + 0.2),
        0.53, 6, trim);
    }
    if (crenellated || belfry) {
      shell.box('stone', around(a, r, wall + 0.52), [2, 1.14, 1.43], 0, stone, [0, a, 0]);
      detail.box('stone', around(a, r, wall + 1.12), [2.14, 0.17, 1.53], 0, trim, [0, a, 0]);
    }
    if (!crenellated && !(i % 2)) {
      detail.rod('brass', around(theta, radius - 0.12, eave + 0.49), [0, -1.07, 0], 0.11, 5);
    }
  }
  if (belfry) {
    detail.rod('brass', [0, wall + 2.45, 0], [0, wall + 2.94, 0], 2.43, 14, 0xc78f5a, 0.81);
    detail.rod('brass', [0, wall + 2.94, 0], [0, eave - 0.6, 0], 1.97, 14, 0xcd986e, 0.62);
    detail.rod('dark', [0, wall + 1.88, 0], [0, eave, 0], 0.33, 8);
  }
  if (!crenellated) {
    shell.rod('stone', [0, eave - 0.23, 0], [0, eave + 0.49, 0], radius - 0.13, merlons, trim);
    shell.rod('granite', [0, eave + 0.45, 0], [0, -1.18, 0], radius - 0.1, merlons, slate, 0.042);
    detail.rod('brass', [0, -2, 0], [0, 0, 0], 0.59, 8, 0xffffff, 0.01);
  } else {
    shell.rod('dark', [0, wall, 0], [0, wall + 0.91, 0], 1.66, 10, 0xffffff, 1.3);
    fires.push({ x, y: y - 0.33, z });
  }
}

// The road, the collision envelope and the chase arm share one elliptic
// arch. The keystone and voussoirs continue across both faces of the span.
function hangingRoad(shell: Batch, detail: Batch, fires: Point[]) {
  const { x, y, z, depth, radius } = span;
  const shape = new T.Shape();
  shape.moveTo(-radius, 0);
  for (let i = 0; i <= 56; i++) {
    const u = -radius * Math.cos(i * PI / 56);
    shape.lineTo(u, soffit(x + u) - y);
  }
  shape.lineTo(radius, 0);
  shape.closePath();
  const wall = new T.ExtrudeGeometry(shape, { depth: depth * 2, bevelEnabled: false });
  shell.put(wall, 'stone', [0, 0, -depth], [1, 1, 1], [0, 0, 0], stone, [0.82, 0.73]);
  wall.dispose();
  shell.box('cobble', [0, 0, 0], [radius * 2, 0.76, depth * 2 + 0.5], 0.08, trim, [0, 0, 0], [31, 3]);
  for (const side of sides) {
    const front = depth * side;
    shell.box('stone', [0, 0.84, front * 0.91], [radius * 2, 1.07, 0.93], 0, stone, [0, 0, 0], [32, 1]);
    detail.box('stone', [0, -1.37, front], [radius * 2, 0.42, 0.82], 0, trim, [0, 0, 0], [29, 1]);
    for (let i = -12; i <= 12; i++) {
      const a = i * 3.04;
      detail.box('stone', [a, 1.61, front * 0.91], [1.52, 0.77, 0.98], 0, trim);
      if (i % 3 === 0 && i !== 0) {
        const h = y - soffit(x + a) - 5;
        detail.box('stone', [a, -h * 0.5 - 1.28, front], [1.44, h, 1.45], 0, trim,
          [0, 0, 0], [1, h * 0.48]);
        detail.rod('dark', [a, 2, front * 0.91], [a, 2.7, front * 0.91], 0.34, 8, 0xffffff, 1.63);
        fires.push({ x: x + a, y: y + 2.64, z: z + front * 0.91 });
      }
    }
    const joint = (i: number, inset: number): XYZ => {
      const u = -radius * Math.cos(i * PI / 39);
      return [u, soffit(x + u) - y + 0.78, front + side * inset];
    };
    for (let i = 0; i < 39; i++) {
      const boss = i === 19;
      detail.beam('stone', joint(i, 0.15), joint(i + 1, 0.15), boss ? 3.4 : 2.24,
        boss ? 1.58 : 1.12, 0.07, boss ? 0xf5dc9c : i % 2 ? trim : 0xc5b59d);
    }
    detail.box('dark', [0, -4.15, front + 0.14 * side], [3.1, 3.1, 0.35], 0.04, 0xffffff, [0, 0, PI / 4]);
    for (const k of sides) {
      detail.beam('brass', [1.58 * k, -3.91, front + 0.36 * side],
        [0, -4.93, front + 0.36 * side], 0.22, 0.16, 0.02);
    }
  }
}

export function buildWatch(scene: T.Scene, kit: Kit, land: RaceTerrain) {
  const root = new T.Group();
  const weather = { value: 0 };
  const blocks = masonry(kit, weather);
  const glow = kit.mat.ember.clone();
  glow.emissiveIntensity = 1.25;
  const swatches = { ...kit, mat: { ...kit.mat, stone: blocks, ember: glow } };
  const fires: Point[] = [];
  const distant: T.Group[] = [];
  root.name = 'Mountain watches and the hanging road';
  function add(p: Point, make: (shell: Batch, detail: Batch) => void) {
    const group = new T.Group(), fine = new T.Group(), shell = new Batch(), detail = new Batch();
    group.position.copy(p);
    root.add(group);
    group.add(fine);
    make(shell, detail);
    lay(shell);
    lay(detail);
    shell.bake(swatches, group);
    detail.bake(swatches, fine);
    distant.push(fine);
  }
  land.foundations.forEach((watch, i) => {
    add(watch, (shell, detail) => tower(watch, i, shell, detail, fires));
  });
  add(span, (shell, detail) => hangingRoad(shell, detail, fires));
  scene.add(root);
  return {
    draw(t: number, camera: T.Camera, air: Air, quality: number) {
      weather.value = t;
      const limit = quality === 0 ? 254 : 405;
      for (const fine of distant) {
        const d = camera.position.distanceToSquared(fine.parent!.position);
        fine.visible = d < limit * limit;
        fine.parent!.visible = d < 1400 * 1400;
      }
      for (const p of fires) {
        const { x, y, z } = p;
        if (camera.position.distanceToSquared(p) > limit * limit) continue;
        const id = 0.07 * x + 0.43 * z;
        const size = (Math.abs(z - span.z) < 10 ? 1.8 : 6) * (0.95 + 0.13 * Math.sin(t * 9 + id));
        air.flame.put(x, y + size * 0.47, z, size * 1.33, size, 1, id, 1, 1, 1);
        air.motes.put(x, y + size * 0.32, z, size * 2.1, size * 2.1, 0.31, id, 3.3, 1.07, 0.21);
        air.plume.put(x + 0.21 * size, y + size, z, size * 1.39, size * 2, 0.2, id, 0.3, 0.27, 0.26);
      }
    },
    dispose() {
      root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
      root.removeFromParent();
      blocks.dispose();
      glow.dispose();
    }
  };
}
