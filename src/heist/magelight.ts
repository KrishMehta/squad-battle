import * as T from 'three';

// Keep the body of the light upright in world space. The strands twist around
// the rising core, so fingers cut across the glow as the hand cups or turns.
export function magelight() {
  const positions: number[] = [], coords: number[] = [], triangles: number[] = [];
  const ring = 18, rows = 32;
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j <= rows; j++) {
      const base = positions.length / 3;
      for (let k = 0; k < ring; k++) {
        const a = 2 * Math.PI * k / ring;
        positions.push(Math.cos(a), j / rows, Math.sin(a));
        coords.push(i, a);
        if (j === 0) continue;
        const m = base + k, n = base + (k + 1) % ring;
        triangles.push(m - ring, m, n, m - ring, n, n - ring);
      }
    }
  }
  // One soft halo, then a few motes shed from the crest in the same draw.
  for (let i = 0; i < 9; i++) {
    const base = positions.length / 3;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      positions.push(x, y, 0);
      coords.push(-1 - i, i * 0.75487766 % 1);
    }
    triangles.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(triangles);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.036, 0), 0.34);
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 1 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time, power;
      varying vec3 v;
      varying float light;
      varying float layer;
      void main() {
        layer = uv.x;
        float t = position.y;
        float s = time * 5.;
        float k = uv.y;
        if (layer < -.5) {
          v = position;
          vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
          light = .92 + .072*sin(1.82*s);
          if (layer < -1.5) {
            float life = fract((.42+.18*k)*time + k + .05*sin(1.3*time+k*12.));
            float a = 14.*k + life*2. + s*.16;
            float r = .028 + .032*k + .017*sin(a+life);
            p += modelViewMatrix * vec4(cos(a)*r, -.022+life*(.148+.1*k), sin(a)*r, 0.);
            light = smoothstep(.05,.42,life)*(1.-smoothstep(.52,1.,life));
            p.xy += v.xy * vec2(.00146,.00235) * (.61+.88*k);
          } else {
            p.xy += v.xy * vec2(.182,.193);
          }
          gl_Position = projectionMatrix*p;
          return;
        }
        float phase = layer * 2.4;
        float wave = t*7.2-s*1.38+phase;
        float diameter = .0148;
        float height = .123;
        vec2 drift = vec2(0.);
        if (layer > .5) {
          float tall = .5+.5*cos(phase+.61*s);
          diameter = .0055 + .004*tall;
          height *= .42+.43*tall;
          float spin = phase+2.5*t+.36*s;
          drift = vec2(cos(spin),sin(spin)) * (.004+.013*sin(3.14*t)) * (1.+.28*sin(wave));
        }
        height *= .98+.079*sin(2.1*s+phase)+.059*cos(1.45*s);
        float y = t * height;
        float u = y/.132;
        float radius = diameter * pow(max(.0, 1.-t), .8) * sqrt(smoothstep(0.,.2,t));
        radius *= 1.+.14*sin(wave*1.72+k*3.) + .064*cos(k*2.-wave*.82);
        drift += vec2(sin(u*5.1-s*.81)+.4*sin(u*10.1-s*1.36), cos(u*4.2-s*.62)) * u*.015;
        drift += vec2(sin(3.23*wave),cos(3.49*wave)) * u*.0024;
        vec2 xz = position.xz * radius + drift;
        vec3 p = vec3(xz.x, y-.045, xz.y);
        p = vec3(p.x,p.y+.045,p.z)*(.33+.67*power)-vec3(0.,.045,0.);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        vec3 normal = normalize(normalMatrix * vec3(position.x,t*.27,position.z));
        float face = clamp(dot(-normalize(eye.xyz), normal), 0., 1.);
        light = (.09+.91*face)*(.91+.09*sin(k*2.+wave));
        v = vec3(t, u, wave);
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float power;
      varying vec3 v;
      varying float light, layer;
      void main() {
        vec3 tint;
        float alpha;
        if (layer < -.5) {
          float d = length(v.xy);
          if (d >= 1.) discard;
          float fade = 1.-smoothstep(.22,1.,d);
          if (layer < -1.5) {
            tint = mix(vec3(.79,2.4,4.),vec3(.028,.4,2.5),smoothstep(.05,.6,d));
            alpha = fade * light * .55;
          } else {
            tint = vec3(.013,.21,1.57);
            alpha = fade*light*.72*exp(-4.24*d);
          }
        } else {
          float t = v.x;
          float bright = 1.-smoothstep(.14,.52,t);
          tint = mix(vec3(.021,.19,2.25),vec3(.039,1.6,4.4),1.-smoothstep(.2,.87,t));
          if (layer < .5) {
            tint += vec3(.51,1.39,3.)*bright;
            alpha = (1.-smoothstep(.5,1.,t))*(.74+.28*bright);
          } else {
            tint += vec3(.01,.16,.83)*bright;
            alpha = (.27+.16*sin(v.z*1.6))*(1.-smoothstep(.4,1.,t));
          }
          alpha *= light*smoothstep(0.,.13,t);
        }
        gl_FragColor = vec4(tint, alpha*power);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(geometry, material);
}
