import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as T from 'three';

import { Rig, v } from './rig';
import { watch } from './spectator';

type Tile = [number, number, number];

function slot(name: string, row: number): Tile {
  if (name === 'Face') return [row % 4 * 2, 4 + Math.floor(row / 4) * 2, 2];
  if (name === 'Hair') return [4, 0, 2];
  if (name === 'Brow') return [6 + row % 2, 0, 1];
  if (name === 'Eyes') return [6 + row % 2, 1 + Math.floor(row / 2), 1];
  return [0, 0, 4];
}

function parts(rig: Rig) {
  const list: T.SkinnedMesh[] = [];
  rig.rider.group.traverse(node => {
    if (node instanceof T.SkinnedMesh &&
        /^(Uniform|Kit\d+|Face|Hair|Eyes|Brow)$/.test(node.name)) list.push(node);
  });
  return list;
}

/** Combine the supplied low-detail clothes, hair and portraits on a
 * single sheet so the stands can share one material and shadow pass. */
export function atlas(rigs: Rig[], quality: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = quality === 0 ? 1024 : 1536;
  const ctx = canvas.getContext('2d')!;
  const unit = canvas.width / 8;
  for (const [row, rig] of rigs.entries()) {
    for (const mesh of parts(rig)) {
      const image = (mesh.material as T.MeshStandardMaterial).map!.image as HTMLImageElement;
      const [x, y, size] = slot(mesh.name, row);
      if (row && (size === 4 || mesh.name === 'Hair')) continue;
      ctx.drawImage(image, x * unit, y * unit, size * unit, size * unit);
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function sample(mesh: T.SkinnedMesh, row: number, size: number) {
  const geo = mesh.geometry;
  const { position: p, uv } = geo.attributes;
  const [u, v, scale] = slot(mesh.name, row);
  const name = mesh.name;
  const limit = Math.floor(size * (name === 'Uniform' ? 1930 : name === 'Face' ? 1090 :
    name === 'Hair' ? 1140 : name === 'Eyes' ? 154 : name === 'Brow' ? 72 : 603));
  const vertices = new Float32Array(p.count * 3);
  const st = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    vertices.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
    st.set([uv.getX(i), uv.getY(i)], i * 2);
  }
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(geo.index!.array), vertices, 3, st, 2, [0.008, 0.008], null,
    limit * 3, 0.12, ['Permissive', 'Prune']
  );
  const [remap, length] = MeshoptSimplifier.compactMesh(indices);
  const source = new Uint32Array(length);
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] < length) source[remap[i]] = i;
  }
  return { mesh, source, indices, u, v, scale };
}

/** Fit a quadratic through three skinned poses in object space. This keeps
 * the reach of each spectator's arm through a clap or a raised fist while
 * avoiding a separate skeleton, mixer and skin texture per seat. */
export function spectatorMesh(rig: Rig, row: number, quality: number) {
  const pieces = parts(rig).map(m => sample(m, row, quality < 0 ? 0.382 : quality === 0 ? 0.635 : 1));
  const count = pieces.reduce((sum, p) => sum + p.source.length, 0);
  const indices: number[] = [];
  const pos = new Float32Array(count * 3);
  const half = new Float32Array(count * 3);
  const full = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const color = new Float32Array(count * 3);
  const p = v();
  for (const [frame, dst] of [pos, half, full].entries()) {
    watch(rig, row, frame * 0.5, 2.73 * row);
    rig.rider.group.updateMatrixWorld(true);
    let offset = 0;
    for (const part of pieces) {
      const { mesh, source, u, v, scale } = part;
      const a = mesh.geometry.attributes;
      if (!frame) for (const id of part.indices) indices.push(offset + id);
      for (const i of source) {
        mesh.getVertexPosition(i, p);
        dst.set(p.toArray(), offset * 3);
        if (!frame) {
          const tint = mesh.name === 'Hair' ? 1.78 : 1.04;
          color.set([a.color.getX(i) * tint, a.color.getY(i) * tint, a.color.getZ(i) * tint], offset * 3);
          uv.set([(u + a.uv.getX(i) * scale) / 8, (v + a.uv.getY(i) * scale) / 8], offset * 2);
        }
        offset++;
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(color, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const normal = geo.attributes.normal.clone();
  geo.setAttribute('position', new T.BufferAttribute(full, 3));
  geo.computeVertexNormals();
  geo.setAttribute('raisedNormal', geo.attributes.normal);
  geo.setAttribute('normal', normal);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  for (let i = 0; i < pos.length; i++) {
    const linear = 4 * half[i] - 3 * pos[i] - full[i];
    full[i] -= pos[i] + linear;
    half[i] = linear;
  }
  geo.setAttribute('swing', new T.BufferAttribute(half, 3));
  geo.setAttribute('curve', new T.BufferAttribute(full, 3));
  geo.boundingSphere = new T.Sphere(v(0, 1.06, 0), 1.24);
  return geo;
}

const uniforms = /* glsl */ `
  attribute vec3 swing;
  attribute vec3 curve;
  attribute vec3 raisedNormal;
  attribute vec4 seat;
  uniform vec2 impulse;

  float cheer() {
    float rhythm = .5 + .5*sin(seat.x + impulse.x * (5. + 4.*seat.y));
    float excited = smoothstep(.18,.66,impulse.y * (.69+.73*seat.z));
    float response = mix(.73+.27*rhythm, rhythm, seat.w);
    return .021+.054*rhythm + .92*excited*response;
  }
`;

const cheering = /* glsl */ `
  #include <begin_vertex>
  float t = cheer();
  transformed += t * (swing + curve*t);
  float shift = sin(2.11*impulse.x + seat.x);
  float loose = smoothstep(.36,1.65,position.y);
  transformed.x += shift * loose * (.035 + .04*t);
  transformed.z += cos(1.6*impulse.x + seat.x) * loose * .043;
  transformed.y += (.016*shift + .039*t)*loose;
  float shape = .88 + .23*seat.y;
  transformed.x *= mix(1.,shape,smoothstep(1.45,1.56,position.y));
`;

export function materials(map: T.Texture) {
  const cloth = new T.MeshStandardMaterial({
    map, vertexColors: true, side: T.DoubleSide, roughness: 0.75, alphaTest: 0.144
  });
  const shadow = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking, map, alphaTest: 0.144, side: T.FrontSide
  });
  const impulse = { value: new T.Vector2() };
  for (const mat of [cloth, shadow]) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.impulse = impulse;
      shader.vertexShader = uniforms + shader.vertexShader
        .replace('#include <begin_vertex>', cheering)
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          objectNormal = normalize(mix(normal, raisedNormal, cheer()));
        `)
        .replace('#include <color_vertex>', `
          #include <color_vertex>
          bool hair = uv.x >= .5 && uv.x < .75 && uv.y < .25;
          if (hair) {
            float strand = dot(vColor.rgb,vec3(.23,.68,.09));
            vec3 dye = mix(vec3(.061,.042,.035),vec3(.61,.36,.184),seat.z*seat.z);
            float ash = smoothstep(.61,.95,seat.y);
            dye = mix(dye,dye.rrr*vec3(.76,.72,.64),ash);
            vColor.rgb = dye*(.31 + 2.7*sqrt(max(strand,.002)));
          } else if (uv.x < .5 && uv.y < .5) {
            vColor.rgb *= mix(vec3(.78,.78,.81),vec3(1.33,1.13,.95),seat.y);
          }
        `);
    };
    mat.customProgramCacheKey = () => 'sparring-gym-spectators';
  }
  return { cloth, shadow, impulse: impulse.value };
}
