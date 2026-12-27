import * as T from 'three';

import { Atelier, Frame, gold, oak, pale, stone } from './craft';

const waterLevel = 1.248;
const nozzle = 1.224;
const height = 4.381;
const reach = 1.22;
const jets = 8;

// The flow accelerates under gravity. Offset the tube radius as the
// water speeds up, and use the same flight time for the travelling glints.
function water(root: T.Group, f: Frame, clock: T.IUniform<number>) {
  const points = [0, waterLevel, 0], indices: number[] = [], uv = [-1, 0];
  const slices = 64;
  for (let i = 0; i <= slices; i++) {
    const a = i / slices * Math.PI * 2;
    points.push(3.113 * Math.sin(a), waterLevel, 3.113 * Math.cos(a));
    uv.push(-1, 0);
    if (i > 0) indices.push(0, i, i + 1);
  }
  const segments = 18, sides = 7;
  const drop = height - waterLevel + 0.25;
  for (let i = 0; i < jets; i++) {
    const a = (i + 0.5) / jets * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
    for (let j = 0; j <= segments; j++) {
      const t = j / segments, y = height + 0.25 * t - drop * t * t;
      const tilt = Math.atan2(2 * drop * t - 0.25, reach);
      const width = 0.053 * Math.sqrt(Math.cos(tilt));
      for (let k = 0; k <= sides; k++) {
        const angle = k * 2 * Math.PI / sides;
        const u = width * Math.sin(angle), v = width * Math.cos(angle);
        const r = nozzle + reach * t + Math.sin(tilt) * v;
        const n = points.length / 3;
        points.push(r * sx + u * sz, y + Math.cos(tilt) * v, r * sz - u * sx);
        uv.push(t, i + k / sides);
        if (j > 0 && k > 0) indices.push(n - sides - 2, n - sides - 1, n, n - sides - 2, n, n - 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    uniforms: { clock, strike: { value: nozzle + reach }, spacing: { value: 2 * Math.PI / jets } },
    vertexShader: `
      uniform float clock;
      varying vec2 flow;
      varying vec3 local, toward, n;
      void main() {
        local = position;
        flow = uv;
        n = normal;
        if (uv.x >= 0.) {
          float pulse = sin(98.*(uv.x - clock*1.2) + uv.y*6.283);
          local += normal * pulse * (.0018+.006*uv.x);
        }
        vec4 world = modelMatrix * vec4(local,1.);
        toward = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float clock, strike, spacing;
      varying vec2 flow;
      varying vec3 local, toward, n;
      void main() {
        vec3 eye = normalize(toward);
        if (flow.x >= 0.) {
          float t = flow.x - clock*1.2;
          float glint = sin(98.*t + flow.y*31.416) * sin(45.*t + flow.y*18.85);
          float edge = 1.-abs(dot(normalize(n),eye));
          vec3 color = vec3(.105,.181,.269) * (.41+.71*edge+glint*.44);
          gl_FragColor = vec4(color+vec3(.19)*smoothstep(.49,.96,glint), .59+edge*.25);
          return;
        }
        vec2 p = local.xz;
        float a = (floor(atan(p.x,p.y)/spacing)+.5)*spacing;
        vec2 r = p - strike*vec2(sin(a),cos(a));
        float d = length(r);
        float wave = 27.*d-7.9*clock;
        vec2 ripple = r/max(.01,d) * sin(wave)*.104/(d+.28);
        ripple += vec2(sin(p.x*9.+clock*.84+p.y*4.),cos(p.y*13.-clock*1.34))*.025;
        vec3 up = normalize(vec3(ripple.x,1.,ripple.y));
        vec3 ray = reflect(-eye,up);
        float rim = pow(1.-clamp(dot(eye,up),0.,1.),3.);
        float silver = pow(max(0.,dot(ray,normalize(vec3(6.94,13.08,-36.)))),98.);
        float splash = (1.-smoothstep(.03,.36,d))*(.24+.11*cos(wave+3.1*sin(p.x*89.+p.y*39.)));
        vec3 color = mix(vec3(.006,.022,.029),vec3(.029,.064,.105),rim);
        color += vec3(.62,.79,1.)*(silver*.37+splash);
        gl_FragColor = vec4(color,.91);
      }`
  });
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = 'Courtyard water';
  mesh.position.set(...f.at(0, 0, 0));
  root.add(mesh);
}

export function courtyardWell(root: T.Group, art: Atelier, f: Frame) {
  f.rod('granite', [0, 0.07, 0], [0, 1.189, 0], 3.168, pale, 32);
  f.rod('stone', [0, 0, 0], [0, 0.21, 0], 3.292, pale, 32, 0.968);
  f.rod('stone', [0, 1.077, 0], [0, 1.196, 0], 3.155, pale, 32, 1.028);
  for (const y of [0.237, 1.062]) f.ring('brass', 0, y, 0, 3.183, 0.036, gold, true);
  f.b.hoop('stone', f.at(0, 1.305, 0), 3.167, 0.145, [Math.PI / 2, 0, 0], 48, 9, pale);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const side = new Frame(f.b, ...f.at(3.162 * Math.sin(a), 0.647, 3.162 * Math.cos(a)), a);
    side.box('stone', 0, 0, 0, 0.201, 0.873, 0.112, pale);
    side.box('stone', 0, 0, 0.048, 0.343, 0.341, 0.066, pale, 0.008, Math.PI / 4);
    side.box('brass', 0, 0, 0.089, 0.185, 0.185, 0.026, gold, 0, Math.PI / 4);
  }
  // A fluted stem carries the upper bowl. Eight bronze outlets empty
  // into the existing stone basin.
  f.rod('stone', [0, 1.18, 0], [0, 1.717, 0], 0.827, pale, 16, 0.592);
  f.rod('stone', [0, 1.688, 0], [0, 3.839, 0], 0.447, pale, 16, 0.722);
  f.rod('stone', [0, 3.662, 0], [0, 4.48, 0], 0.368, pale, 24, 2.809);
  for (const [y, r] of [[1.72, 0.503], [1.893, 0.446], [3.556, 0.358], [3.74, 0.427], [4.494, 1.06]]) {
    f.ring('brass', 0, y, 0, r, 0.052, gold, true);
    f.ring('stone', 0, y - 0.077, 0, r, 0.068, stone, true);
  }
  for (let i = 0; i < jets; i++) {
    const a = (i + 0.5) / jets * Math.PI * 2;
    const face = new Frame(f.b, ...f.at(0, 0, 0), a);
    face.rod('stone', [0, 1.887, 0.444], [0, 3.629, 0.325], 0.048, pale);
    face.rod('brass', [0, 4.289, 0.835], [0, height, nozzle], 0.124, gold, 9, 0.62);
    face.ring('brass', 0, height, nozzle, 0.074, 0.017, gold);
  }

  // Leave the exercise bell and its interaction point unobstructed.
  const bracket = new Frame(f.b, ...f.at(0, 0, 3.316));
  bracket.box('stone', 0, 0.556, -0.104, 0.592, 1.113, 0.277, pale, 0.016);
  bracket.box('timber', 0, 0.598, 0.053, 0.12, 0.812, 0.095, oak);
  for (const y of [0.182, 0.746]) bracket.box('iron', 0, y, 0.033, 0.213, 0.059, 0.169);
  bracket.box('timber', 0, 0.984, 0.092, 0.733, 0.213, 0.098, oak, 0.011);
  art.sign(root, bracket, 'Exercise bell', 0.984, 0.143, 0.689);
  bracket.box('stone', 0, 1.164, -0.058, 0.447, 0.104, 0.287, pale, 0.017);
  bracket.ring('brass', 0, 1.744, 0.054, 0.073, 0.015, gold);
  bracket.rod('brass', [0, 1.632, 0.054], [0, 1.685, 0.054], 0.047, gold);
  water(root, f, art.clock);
}
