import * as T from 'three';

import type { XYZ } from '../scene/kit';
import type { Atelier, Frame } from './craft';

// A flame rotates with the wick, so the hot edge and the dark core
// separate when looking across the desk. The room owns its geometry.
function wick(art: Atelier, root: T.Group, point: XYZ) {
  const profile = [[0, 0], [0.006, 0.003], [0.012, 0.011], [0.014, 0.022],
    [0.013, 0.032], [0.009, 0.046], [0.005, 0.061], [0.0018, 0.079], [0, 0.093]];
  const geometry = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 12);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: art.clock, phase: { value: point[0] * 8.77 + point[2] * 3.71 } },
    vertexShader: `
      uniform float time, phase;
      varying vec2 uvFlame;
      void main() {
        vec3 p = position;
        float h = p.y / .093;
        float gust = sin(9.5*time+phase);
        float curl = sin(4.77*time+phase*.89-3.2*h);
        p.y *= 1. + h * (.078*gust+.045*sin(18.4*time+phase));
        p.x += h*h * (.007*curl + .006*sin(time*3.6)+.004);
        p.z += .006*h*h*gust;
        vec4 eye = modelViewMatrix * vec4(p,1.);
        uvFlame = vec2(h, abs(dot(normalize(eye.xyz),normalMatrix*normal)));
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 uvFlame;
      void main() {
        float h = uvFlame.x, facing = uvFlame.y;
        float hot = smoothstep(.05,.39,h) * (1.-smoothstep(.57,.94,h));
        vec3 colour = mix(vec3(4.1,.62,.052),vec3(7.,4.6,1.17),hot);
        colour = mix(vec3(.081,.39,1.97),colour,smoothstep(.01,.19,h));
        float a = .24+.76*smoothstep(.046,.38,facing);
        a *= .29+.71*smoothstep(.034,.32,h+.14*(1.-facing));
        gl_FragColor = vec4(colour,a*(1.-smoothstep(.76,1.,h)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const flame = new T.Mesh(geometry, material);
  flame.position.set(...point);
  flame.name = 'Candle flame';
  root.add(flame);
}

export function beeswax(art: Atelier, root: T.Group, f: Frame, base: number, h: number) {
  f.rod('leaf', [0, base, 0], [0, h - 0.009, 0], 0.046, 0xe6c08f, 18, 0.98);
  f.ring('paint', 0, h - 0.007, 0, 0.039, 0.0078, 0xffdc9a, true);
  f.rod('paint', [0, h - 0.009, 0], [0, h - 0.006, 0], 0.034, 0xce904b, 14);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.41 + f.x * 6.5;
    const x = 0.044 * Math.sin(a), z = 0.044 * Math.cos(a);
    const tip = h - (h - base) * (0.18 + 0.13 * i);
    f.rod('leaf', [x, h - 0.004, z], [x, tip, z], 0.0067, 0xffdb99, 7, 0.51);
    f.rod('leaf', [x, tip + 0.008, z], [x, tip - 0.004, z], 0.0037, 0xffce8b, 7, 1.42);
    f.rod('leaf', [x, tip - 0.004, z], [x, tip - 0.009, z], 0.0052, 0xffce8b, 7, 0.3);
  }
  f.rod('dark', [0, h - 0.007, 0], [0.004, h + 0.022, 0], 0.0025);
  wick(art, root, f.at(0, h + 0.007, 0));
  art.halo(root, f.at(0, h + 0.044, 0), 0.72);
}
