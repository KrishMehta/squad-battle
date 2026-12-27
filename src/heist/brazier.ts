import * as T from 'three';

import { random } from '../scene/kit';
import { Atelier, Frame, gold, stone } from './craft';

// Each tongue has a different height and phase. The embers share one
// draw with the fire and drift above the bowl in camera-facing slivers.
function flames(art: Atelier, f: Frame, h: number) {
  const rand = random(Math.floor((f.x + 23) * 2311 + f.z * 23));
  const points: number[] = [], indices: number[] = [], uv: number[] = [];
  const sides = 5, rows = 8;
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, r = 0.205 * Math.sqrt(i / 15);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const phase = rand() * 6.28;
    const radius = 0.09 + rand() * 0.044 - r * 0.17;
    const length = 0.46 + rand() * 0.18 - r * 1.09;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, w = radius * (1 - t) ** 0.76;
      const base = points.length / 3;
      for (let k = 0; k < sides; k++) {
        const angle = k / sides * 2 * Math.PI + phase;
        points.push(x + w * Math.cos(angle), length * t, z + w * Math.sin(angle));
        uv.push(t, phase);
        if (j > 0) {
          const u = base + k, v = base + (k + 1) % sides;
          indices.push(u - sides, u, v, u - sides, v, v - sides);
        }
      }
    }
  }
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4, x = Math.sin(a) * 0.193, z = Math.cos(a) * 0.193;
    const phase = rand(), base = points.length / 3;
    const size = 0.013 + rand() * 0.017;
    for (let k = 0; k < 4; k++) {
      points.push(x, (k % 2) * size, z);
      uv.push(k - 4, phase);
    }
    indices.push(base, base + 1, base + 2, base + 1, base + 2, base + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.64, 0), 0.83);
  const material = new T.ShaderMaterial({
    uniforms: { clock: art.clock },
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    vertexShader: `
      uniform float clock;
      varying vec4 heat;
      varying vec2 ember;
      void main() {
        vec3 p = position;
        float t = uv.x, phase = uv.y;
        if (t < 0.) {
          float rise = fract(clock*(.68+.24*phase)+phase);
          p.xz += vec2(sin(rise*4.+phase*39.),cos(rise*6.+phase*17.))*rise*.19;
          p.y += rise*(.87+phase*.47);
          vec4 eye = modelViewMatrix*vec4(p,1.);
          ember = vec2(step(-2.,t),mod(-t,2.))*2.-1.;
          eye.x += ember.x*.006+ember.y*sin(phase*33.+clock*4.)*.005;
          gl_Position = projectionMatrix*eye;
          heat = vec4(3.6,.68,.075,(1.-smoothstep(.46,1.,rise))*.88);
          return;
        }
        ember = vec2(0.);
        float flicker = .16*sin(clock*9.7+phase)+.085*sin(clock*16.3+phase*3.);
        float curl = t*7.3-clock*10.6+phase;
        p.y *= 1.+flicker;
        p.xz *= 1.-t*.42;
        p.xz += vec2(sin(curl),cos(curl*.91))*t*.054;
        p.x += sin(clock*4.8+t*3.1)*t*t*.052;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
        vec3 base = mix(vec3(4.85,1.94,.45),vec3(3.8,.57,.035),smoothstep(.11,.47,t));
        heat.rgb = mix(base,vec3(1.25,.081,.007),smoothstep(.41,.94,t));
        heat.a = (.45+.23*sin(curl))*(1.-smoothstep(.29,.97,t));
      }`,
    fragmentShader: `
      varying vec4 heat;
      varying vec2 ember;
      void main() { gl_FragColor = vec4(heat.rgb,heat.a*(1.-smoothstep(.14,1.,length(ember)))); }`
  });
  const fire = new T.Mesh(geometry, material);
  fire.name = 'Brazier flames';
  fire.position.set(...f.at(0, h - 0.036, 0));
  return fire;
}

export function brazier(art: Atelier, root: T.Group, f: Frame, h: number) {
  f.rod('stone', [0, 0.01, 0], [0, 0.14, 0], 0.369, stone, 8, 0.92);
  f.rod('iron', [0, 0.14, 0], [0, 0.32, 0], 0.284, 0xaf9988, 12, 0.52);
  f.rod('iron', [0, 0.3, 0], [0, h - 0.32, 0], 0.142, 0xb19b88, 10, 0.78);
  for (const y of [0.35, h - 0.47, h - 0.38]) {
    f.rod('brass', [0, y - 0.028, 0], [0, y + 0.028, 0], 0.155, gold, 12);
  }
  f.rod('brass', [0, h - 0.33, 0], [0, h - 0.042, 0], 0.141, 0xffedbf, 16, 2.27);
  f.rod('ember', [0, h - 0.044, 0], [0, h - 0.03, 0], 0.302, 0xff924a, 16);
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * Math.PI / 4), z = Math.sin(i * Math.PI / 4);
    f.rod('iron', [x * 0.122, h - 0.387, z * 0.122], [x * 0.324, h - 0.05, z * 0.324], 0.032, 0xb9a081, 5);
    f.rod('brass', [x * 0.324, h - 0.052, z * 0.324], [x * 0.287, h + 0.133, z * 0.287], 0.021, gold, 6, 0.66);
  }
  f.ring('iron', 0, h - 0.042, 0, 0.316, 0.05, 0xad8165, true);
  f.ring('brass', 0, h + 0.11, 0, 0.294, 0.016, gold, true);
  root.add(flames(art, f, h));
  art.halo(root, f.at(0, h + 0.17, 0), 2.69);
}
