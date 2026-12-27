import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, type Scene } from 'three';

import type { Stage } from '../scene/stage';
import { atmosphere, finish } from '../world/atmosphere';

// The atlas supplied with the academy stores the glass mask in alpha. Give
// the illuminated bays a warm interior that stays bright after the sun sets.
const fragmentShader = /* glsl */ `
  ${atmosphere}
  uniform sampler2D stonework;
  varying vec3 vWorld, vLight;
  varying vec4 vTile;
  void main() {
    float slot = floor(vTile.z + .5);
    vec2 cell = vec2(mod(slot, 4.), 3. - floor(slot / 4.));
    vec2 uv = (cell + .046875 + .90625 * fract(vTile.xy)) * .25;
    vec2 dx = dFdx(vTile.xy) * .2265625;
    vec2 dy = dFdy(vTile.xy) * .2265625;
    vec4 tile = textureGrad(stonework, uv, dx, dy);
    vec3 stone = pow(tile.rgb, vec3(2.2));
    vec3 color = stone * vLight * (.94 + .18 * vTile.w);
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 eye = normalize(cameraPosition - vWorld);
    if (slot == 5. || slot == 13. || slot == 9.) {
      float edge = pow(1. - clamp(dot(n, eye), 0., 1.), 2.);
      float sheen = pow(max(0., dot(n, normalize(sun + eye))), 14.);
      float open = smoothstep(.09, .59, vLight.b);
      color += vec3(.039, .063, .087) * edge * open;
      color += vec3(.164, .081, .033) * sheen * open * (.78 + tile.g);
    }
    if (slot == 7.) color += stone * (.45 + .17 * n.y);
    if (slot == 10.) color += vec3(.16, .082, .023);
    float reach = length(vWorld - cameraPosition);
    vec3 veil = vec3(.117, .167, .236) + beam * .184 * pow(max(0., dot(-eye, sun)), 7.);
    color = mix(aerialPerspective(color, vWorld), veil, smoothstep(122.,610.,reach)*.24+.022);

    // Warm openings of different intensities stay fixed as the camera moves.
    float room = fract(dot(floor(vTile.xy), vec2(.42981, .36731)) + vTile.w);
    float candle = .91 + .055 * sin(weatherTime * 2.91 + room * 37.)
                         + .035 * sin(weatherTime * 5.54 + room * 111.);
    float lit = slot == 12. ? .83 : smoothstep(.23, .69, room);
    float mask = max(0., 1. - tile.a);
    float glow = max(0., 1. - textureLod(stonework, uv, 4.).a);
    vec3 fire = mix(vec3(4.7, 1.05, .18), vec3(5.9, 2.7, .77), room);
    color += fire * (mask + .17 * glow) * lit * candle * exp(-.0021 * reach);
    gl_FragColor = vec4(color, 1.);
    ${finish}
  }
`;

// Add low banks to the supplied sky material. Separate curved banks move
// at different speeds between the towers and the waterfall.
function mist(scene: Scene) {
  const source = scene.getObjectByName('Wind through the passes') as Mesh;
  const vertices = [], bank = [], index = [];
  const clouds = [
    [81, -78, -129, 138, 48, 0.37, -0.085],
    [132, -90, -158, 179, 41, 0.48, 0.046],
    [198, -83, -171, 128, 50, 0.48, -0.081],
    [202, -57, -219, 123, 44, 0.34, 0.055],
    [119, -69, -243, 134, 34, 0.29, -0.073],
    [221, -116, -91, 204, 71, 0.63, 0.043]
  ];
  for (const [i, [x, y, z, w, h, alpha, slope]] of clouds.entries()) {
    const start = vertices.length / 3;
    for (let k = 0; k <= 6; k++) {
      const u = k / 6 - 0.5;
      const arc = 0.24 * w * u * u;
      for (const v of [-0.5, 0.5]) {
        vertices.push(x + 0.66 * w * u + arc, y + h * v + w * u * slope, z + 0.75 * w * u - arc);
        bank.push(u * 2, v * 2, alpha, 13 + i * 3);
      }
      if (k < 6) {
        const a = start + 2 * k;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('bank', new Float32BufferAttribute(bank, 4));
  geometry.setIndex(index);
  const veil = new Mesh(geometry, source.material);
  veil.renderOrder = -79;
  veil.name = 'Mist below the lantern keep';
  return veil;
}

export class Lamps {
  private walls = new Map<Mesh, ShaderMaterial>();
  private evening: ShaderMaterial;

  private veil: Mesh;

  constructor(private stage: Stage) {
    this.veil = mist(stage.scene);
    stage.world.castle.traverse(node => {
      if (node instanceof Mesh && node.material instanceof ShaderMaterial) this.walls.set(node, node.material);
    });
    const source = this.walls.values().next().value!;
    this.evening = new ShaderMaterial({
      uniforms: source.uniforms, vertexShader: source.vertexShader, fragmentShader, side: DoubleSide
    });
  }

  enable(value: boolean) {
    if (value) this.stage.scene.add(this.veil);
    else this.veil.removeFromParent();
    for (const [mesh, original] of this.walls) mesh.material = value ? this.evening : original;
  }

  dispose() {
    this.enable(false);
    this.evening.dispose();
    this.veil.geometry.dispose();
  }
}
