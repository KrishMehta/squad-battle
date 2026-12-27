import * as T from 'three';

import type { Rider, RiderPose } from '../rider';
import type { Grasp } from '../rider/pose';
import { Batch } from '../scene/kit';
import type { Point } from '../sim/course';
import { Frame, gold, half, oak, walnut, type Atelier } from './craft';
import { Hardware } from './hand-props';
import { dossier, files } from './intelligence';
import type { Interior } from './interior';
import { eyeHeight, type Player } from './motion';
import { dispatch, stamp, vellum } from './paper';
import { chamber, floorY } from './plan';
import { distance as distanceTo, limit, relative, trace, type Leaves } from './space';

export interface Hold {
  file?: string;
  door?: string;
  rolling?: boolean;
  turn?: number;
  incline?: number;
  zoom?: number;
  carry?: boolean;
  atlas?: boolean;
  reach?: Point;
  extend?: number;
  unfold?: number;
  present?: boolean;
  drawer?: number;
  collected?: string[];
}

function lantern() {
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      void main(){
        vec4 center = modelViewMatrix * vec4(0.,0.,0.,1.);
        p=uv;
        center.xy+=position.xy;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time;
      float random(vec2 uv){return fract(sin(dot(uv,vec2(23.95,77.11)))*3548.45);}
      float swirl(vec2 uv){
        vec2 a=floor(uv), f=fract(uv); f=f*f*(3.-2.*f);
        return mix(mix(random(a),random(a+vec2(1.,0.)),f.x),mix(random(a+vec2(0.,1.)),random(a+1.),f.x),f.y);
      }
      void main(){
        vec2 u=(p-vec2(.5,.38))*vec2(4.3,2.4);
        float base=u.y+.24;
        float s=time*2.4;
        float n=swirl(u*vec2(4.,3.)-vec2(.1,s))*.5+swirl(u*8.-vec2(.8,2.4*s))*.15;
        float outer=length(u*vec2(.84,.74));
        u.x+=base*.1*sin(8.*base-s)+base*.21*sin(4.*base-.75*s);
        float width=max(.03,.194-.19*base+.073*sin(base*5.-s*.69));
        float d=length(vec2(u.x/width,(base-.316)/(.412+n*.71)));
        float f=(1.-smoothstep(.68,1.15,d+n*.59))*smoothstep(-.22,.16,base);
        float core=(1.-smoothstep(.1,.84,d))*(1.-smoothstep(.13,.52,base));
        vec3 rgb=vec3(.02,.27,1.47)*exp(-outer*3.3)*.43+vec3(.03,.7,2.5)*f+vec3(1.24,2.4,3.9)*core;
        float cutoff=1.-smoothstep(.61,1.16,outer);
        gl_FragColor=vec4(rgb*cutoff,cutoff);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(new T.PlaneGeometry(0.39, 0.398), material);
}

function parcel(art: Atelier) {
  const root = new T.Group(), b = new Batch();
  const f = new Frame(b, 0, 0, 0);
  const cover = art.print('binding', () => {
    const pen = dispatch('The northern command', 'Military survey', ' ');
    const { width: w, height: h } = pen.canvas;
    pen.fillStyle = '#d2b283';
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = '#8d432f'; pen.strokeStyle = '#954531';
    for (const a of [0.045, 0.058, 0.242, 0.758, 0.942, 0.955]) pen.fillRect(0, h * a, w, 4);
    for (let i = 0; i < 45000; i++) {
      const t = Math.sin(i * 894.99) * 0.46;
      pen.fillStyle = i % 3 ? '#73442812' : '#eeeecc2d';
      pen.fillRect((0.52 + t) * w, (0.5 + Math.sin(17.72 * i) * 0.5) * h, 3.4, 2.1);
    }
    for (let i = 0; i < w; i += 22) {
      pen.fillStyle = '#873321aa';
      pen.fillRect(i, h * 0.077, 9, 5); pen.fillRect(i, h * 0.923, 9, 5);
    }
    return pen;
  });
  const skin = new T.Mesh(new T.CylinderGeometry(0.061, 0.061, 1.042, 28), cover);
  skin.rotation.z = half; skin.castShadow = skin.receiveShadow = true;
  root.add(skin);
  f.rod('timber', [-0.519, -0.016, 0.058], [0.519, -0.016, 0.058], 0.004, 0xa3654c, 6);
  f.rod('paint', [0.19, 0.001, 0.059], [0.19, 0.001, 0.077], 0.031, 0x8f1c18, 14);
  for (const sign of [-1, 1]) {
    f.rod('timber', [0.515 * sign, 0, 0], [0.64 * sign, 0, 0], 0.047, walnut, 12);
    f.rod('brass', [0.566 * sign, 0, 0], [0.612 * sign, 0, 0], 0.064, gold, 12);
    f.rod('timber', [0.174 * sign, 0, 0], [0.21 * sign, 0, 0], 0.065, 0x8d3b24, 18);
    for (const x of [0.176, 0.206]) f.rod('brass', [x * sign, 0, 0], [(x + 0.003) * sign, 0, 0], 0.066, gold, 24);
  }
  b.bake(art.kit, root);
  return root;
}

const cup = (weight: number): Grasp => ({
  fingers: [0.18, 0.22, -0.94], palm: [0.13, 1, 0.22], curl: 0.26, weight, thumb: [-0.12, 0.4, -0.6]
});
const grip = (side: number, weight = 1): Grasp => ({
  fingers: [-side * 0.31, 0.68, -0.94], palm: [-side, -0.08, 0.22], curl: 0.3, weight
});
const contact = (weight: number): Grasp => ({
  fingers: [-0.16, 0.3, -0.85], palm: [0, -1, -0.12], curl: 0.22, weight
});
const gripMap = (weight: number): Grasp => ({
  fingers: [0, 0.52, -0.96], palm: [0, 1, 0.66], curl: 0.84, weight
});

export class Hands {
  readonly root = new T.Group();
  readonly flame = lantern();
  readonly roll: T.Group;
  readonly paper: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  private readonly reverse: T.MeshStandardMaterial;
  readonly things = new Map<string, T.Group>();
  private readonly hardware: Hardware;
  private glow = 0;
  private carrying = 0;
  private reading = 0;
  private readonly handBone: T.Object3D;
  private readonly tip: T.Object3D;
  private readonly wrist = new T.Vector3();
  private readonly fingers = new T.Vector3();
  private readonly moving = new T.Vector3();
  private readonly original = new T.Vector3();
  private scale = 0;
  private readonly corner = new T.Vector3();
  private readonly aim = new T.Vector3();

  constructor(readonly env: Interior, readonly rider: Rider) {
    const art = env.art;
    this.hardware = new Hardware(art.kit);
    this.roll = parcel(art);
    // Balance reflected light against a little transmitted light. The held
    // sheet stays legible beside a candle without changing the wall chart.
    const face = art.scroll.clone();
    face.side = T.FrontSide;
    face.color.set(0x897f77);
    face.emissive.set(0xfff8f2);
    face.emissiveIntensity = 0.54;
    this.paper = new T.Mesh(new T.PlaneGeometry(1, 1, 64, 10), face);
    this.reverse = art.print('reverse', () => {
      const c = vellum(424, 544, 747);
      stamp(c, 212, 250, 142, '#60291964');
      return c;
    }).clone();
    this.reverse.side = T.BackSide;
    this.reverse.emissiveIntensity = 0.19;
    this.paper.add(new T.Mesh(this.paper.geometry, this.reverse));
    this.paper.castShadow = this.paper.receiveShadow = true;
    this.root.name = 'Evidence and gear';
    this.roll.name = 'Military chart roll';
    this.paper.name = 'Held document';
    this.flame.name = 'Lesser magic';
    this.root.add(this.roll, this.paper, this.flame);
    this.handBone = rider.group.getObjectByName('PalmL')!;
    this.tip = rider.group.getObjectByName('TipsL')!;
    for (const file of files) {
      const g = new T.Group();
      g.position.copy(file);
      g.name = file.name;
      this.things.set(file.id, g);
      this.root.add(g);
      if (file.kind === 'paper') {
        const mat = art.print('doc-' + file.id, () => dispatch(file.name, file.author, file.text));
        art.panel(g, mat, [0, 0, 0], 0.323, 0.417, file.x * 0.37 % 0.4 - 0.19, -half);
        art.shadow(g, [0.012, -0.005, 0.014], 0.53, 0.67);
      } else if (file.kind === 'object') {
        this.hardware.mount(file.id, g);
      } else if (file.id === 'pump' || file.kind === 'decoy') {
        const b = new Batch(), f = new Frame(b, 0, 0, 0);
        if (file.kind === 'decoy') {
          f.rod('timber', [0, -0.98, 0], [0, 0.46, 0], 0.04, oak);
          f.rod('brass', [0, 0, 0], [0, 0.33, 0], 0.195, gold, 15, 0.39);
          f.ring('brass', 0, 0.05, 0, 0.18, 0.026, gold, true);
        } else {
          f.rod('iron', [0, 0, 0], [0, 0.28, 0], 0.038);
          f.ring('brass', 0, 0.28, 0, 0.22, 0.03, gold, true);
          f.box('brass', 0, 0.28, 0, 0.45, 0.037, 0.038);
        }
        b.bake(art.kit, g);
      }
    }
    env.scene.add(this.root, rider.group);
  }

  pose(p: Player, leaves: Leaves, hold: Hold, dt: number, clock: number, camera?: T.PerspectiveCamera) {
    const { rider, paper, env, roll } = this;
    const r = chamber(p.x, p.z)!;
    const amount = Math.min(1, p.speed / 1.9);
    const speed = p.speed;
    const low = p.low;
    const look = p.pitch;
    const height = eyeHeight(p);
    rider.group.position.copy(p);
    rider.group.rotation.y = -p.yaw;
    const forward = relative(p, p.yaw, 0.24);
    const gradient = r.room === 'stairs' ? limit((floorY(forward.x, forward.z) - p.y) / 0.24, -0.37, 0.37) : 0;
    const pose: RiderPose = {
      state: p.crouching ? 'crouch' : p.speed > 0.1 ? 'move' : 'idle',
      speed, slope: Math.atan(gradient), phase: p.gait, stamina: p.stamina, lean: p.lean,
      gazePitch: limit(look, -0.91, 0.68) * 0.85, wind: r.id === 'court' ? 0.72 : 0.14,
      strafe: limit((p.vx * Math.cos(p.yaw) + p.vz * Math.sin(p.yaw)) / 2.3, -1, 1)
    };
    const weight = 1 - Math.exp(-dt * 13);
    const reading = !!hold.file || !!hold.atlas || !!hold.present;
    const object = hold.file && dossier[hold.file].kind === 'object' ? this.things.get(hold.file) : undefined;
    const carrying = !!hold.carry && !reading;
    const signal = p.gesture > 0 && !reading;
    this.carrying += (Number(carrying) - this.carrying) * weight;
    this.reading += (Number(reading) - this.reading) * weight;
    this.glow += (Number(p.flame && !reading) - this.glow) * weight;
    const chest = relative(p, p.yaw, 0.09 + low * 0.21, 0.35 * p.lean, height - 0.2);
    const place = (ahead: number, across: number, up: number) => {
      const end = relative(chest, p.yaw, ahead, across, up);
      const f = trace(chest, end, leaves, 0.067);
      return this.moving.copy(chest).lerp(end, f).clone();
    };
    const eyes = camera ? camera.near < 0.05 : env.engine.prefs.first;
    const lens = eyes ? Math.tan((camera?.fov ?? env.engine.prefs.fov) * Math.PI / 360) : 0.695;
    const aspect = camera?.aspect ?? 1.7;
    const ratio = limit(0.684 / lens, 0.675, 1.44);
    const eye = eyes && camera ? camera.position : relative(p, p.yaw, 0.127 + 0.182 * low, 0.42 * p.lean, height);
    const inView = (depth: number, x: number, y: number, pad: number) => {
      const pitch = limit(look, -0.69, 0.42);
      const c = Math.cos(pitch), s = Math.sin(pitch);
      const lift = lens * y;
      const front = relative(eye, p.yaw, depth * (c - s * lift), depth * x * lens * aspect, depth * (s + c * lift));
      const safe = trace(eye, front, leaves, pad);
      return this.moving.copy(eye).lerp(front, safe);
    };
    const follow = limit(look, -0.55, 0.45);
    const sway = Math.cos(p.gait) * 0.023 * amount;
    const breathe = Math.sin(p.breath) * 0.008;

    roll.visible = carrying;
    if (carrying) {
      roll.position.copy(place(0.481, 0.128, -0.049 + sway * 0.64 + follow * 0.44));
      roll.rotation.set(0, -p.yaw + 0.26, 0.155 + sway, 'YXZ');
      const grasp = (x: number) => this.aim.set(x, 0.003, 0.059).applyQuaternion(roll.quaternion).add(roll.position).clone();
      pose.leftHand = grasp(-0.283);
      pose.rightHand = grasp(0.134);
      pose.leftGrip = pose.rightGrip = gripMap(this.carrying);
    }
    paper.visible = reading && !object;
    this.scale += ((hold.zoom ?? 0) - this.scale) * weight;
    const turn = hold.file ? hold.turn ?? 0 : 0, tilt = hold.file ? hold.incline ?? 0 : 0;
    if (object) {
      const t = this.reading;
      const file = dossier[hold.file!];
      this.original.copy(distanceTo(p, file) < 1.73 ? file : chest);
      const depth = limit((0.366 - 0.092 * this.scale) * ratio ** 0.71, 0.207, 0.49);
      const target = inView(depth, eyes ? -0.238 : 0, 0.055, 0.078);
      const flip = Math.cos(turn) < 0 ? -1 : 1;
      target.y += breathe * 0.51;
      object.position.copy(this.original).lerp(target, t);
      object.rotation.set((1.358 + tilt) * t, -p.yaw + turn, 0.124, 'YXZ');
      const x = file.id === 'key' ? (flip > 0 ? 0.049 : -0.12) : flip * (file.id === 'wax' ? 0.061 : 0.084);
      const z = file.id === 'key' ? 0 : 0.025;
      pose.rightHand = this.aim.set(x, 0.019, z).applyQuaternion(object.quaternion).add(object.position);
      pose.rightGrip = { fingers: [-0.22, 1, -0.25], palm: [-1, 0.04, -0.37], curl: 0.63, weight: t };
    } else if (reading) {
      const file = hold.file ? dossier[hold.file] : undefined;
      const presentation = !!hold.present;
      const open = presentation ? limit(hold.unfold ?? 1) : 1;
      const t = this.reading;
      // Keep the dispatch clear of the controls and the officers in view.
      // The plan is itself a pointing surface in the first-person camera.
      const atlas = hold.atlas && eyes && camera;
      const depth = limit((hold.atlas ? 0.317 : 0.398 - this.scale * 0.066) * ratio ** 0.746, 0.239, 0.496);
      const portion = presentation ? Math.min(0.323, aspect * (0.29 - 0.048 * ratio) / 1.6) :
        hold.atlas ? Math.min(0.674, aspect * 0.317) : 0.658 + this.scale * 0.135;
      const dx = !eyes ? 0 : presentation ? -0.608 : hold.atlas ? -0.441 : aspect > 2 ? -0.302 : -0.217;
      const front = inView(depth, dx, presentation ? -0.126 : 0.016, 0.043);
      front.y += breathe * 0.51;
      let available = Math.min(depth, front.distanceTo(eye));
      if (atlas) {
        const point = (x: number, y: number) => this.corner.set(x * lens * aspect, y * lens, -1)
          .multiplyScalar(depth).applyQuaternion(camera.quaternion).add(camera.position);
        let clear = 1;
        for (const x of [dx - 0.485, dx, dx + 0.485]) for (const y of [-portion, 0, portion]) {
          clear = Math.min(clear, trace(camera.position, point(x, y), leaves, 0.023));
        }
        available = Math.max(0.065, depth * clear);
        front.copy(camera.position).lerp(point(dx, 0), available / depth);
      }
      // Tip the page without pushing the nearer two corners through the lens.
      const span = Math.abs(Math.sin(turn)) * 0.774 + Math.abs(Math.sin(tilt) * Math.cos(turn));
      const fit = Math.min(1, 1.072 / (1 + lens * portion * span));
      const h = atlas ? 2 * lens * available * portion : limit(2 * lens * available * portion * fit, 0.12, 0.396);
      const w = h * (file ? 0.774 : presentation ? 1.6 : 1400 / 920);
      this.original.copy(file && distanceTo(p, file) < 1.7 ? file : chest);
      paper.position.copy(this.original).lerp(front, t);
      paper.rotation.set(limit(look, -0.46, 0.26) - 0.063 + tilt - (1 - t) * 1.2, -p.yaw + turn, 0.016, 'YXZ');
      if (atlas) paper.quaternion.slerp(camera.quaternion, t);
      paper.scale.set(w, h, atlas ? Math.min(0.71, available * 2) : 1);
      const source = file ? env.art.print('doc-' + file.id, () => dispatch(file.name, file.author, file.text)) :
        presentation ? env.art.globe : env.art.scroll;
      paper.material.map = paper.material.emissiveMap = source.map;
      const { position: pos, uv } = paper.geometry.attributes;
      // The drawing does not stretch. The unopened sheet winds around
      // each stave and the hands follow the two advancing edges.
      const edge = 0.139 + 0.361 * open * open * (3 - 2 * open);
      const radius = 0.019;
      for (let i = 0; i < pos.count; i++) {
        const x = uv.getX(i) - 0.5, y = uv.getY(i) - 0.5;
        const a = Math.max(0, Math.abs(x) - edge) * w / radius;
        const curl = radius * Math.sin(a) / w;
        pos.setX(i, Math.sign(x) * (Math.min(Math.abs(x), edge) + curl));
        const ripple = 0.004 * Math.sin(7 * x + y * 3 + 1.7 * clock) * (0.55 + y);
        pos.setZ(i, 0.033 * x * x + ripple + radius * (1 - Math.cos(a)));
      }
      pos.needsUpdate = true;
      paper.geometry.computeVertexNormals();
      const facing = Math.cos(turn);
      const handedness = facing < 0 ? -1 : 1;
      for (const side of [-1, 1]) {
        const x = side * handedness * edge * w * (presentation ? 1.025 : 1.091);
        const y = -h * (side > 0 ? 0.321 : 0.281);
        const z = handedness * (0.005 + 0.026 * (1 - open));
        const target = new T.Vector3(x, y, z).applyQuaternion(paper.quaternion).add(paper.position);
        const fingers = grip(side, t * limit(Math.abs(facing) * 2.4, 0.27, 1));
        if (side > 0) { pose.rightHand = target; pose.rightGrip = fingers; }
        else { pose.leftHand = target; pose.leftGrip = fingers; }
      }
    } else {
      if (this.glow > 0.035) {
        pose.leftHand = place(0.431 + sway + low * 0.036, -0.236 + sway * 0.3, -0.056 + follow * 0.417 + breathe + sway * 0.29);
        pose.leftGrip = cup(this.glow);
      }
      if (signal) {
        const f = Math.sin(Math.PI * limit(p.gesture / 0.94));
        pose.rightHand = place(0.466, 0.19 + 0.081 * f, 0.005 + follow * 0.31);
        pose.rightGrip = { fingers: [0.02, 0.98, -0.39], palm: [0.08, 0.16, -0.98], curl: 0.12, weight: limit(f * 1.52) };
      }
      if (hold.reach) {
        const reach = hold.extend ?? 1;
        const target = new T.Vector3().copy(hold.reach);
        const base = relative(chest, p.yaw, 0, 0.165);
        this.aim.copy(target).sub(base).clampLength(0, 0.72);
        pose.rightHand = this.aim.add(base);
        pose.rightGrip = contact(reach);
      }
    }
    rider.update(dt, pose);
    this.flame.visible = this.glow > 0.035;
    if (this.flame.visible) {
      this.handBone.getWorldPosition(this.wrist);
      this.tip.getWorldPosition(this.fingers);
      this.flame.position.copy(this.wrist).lerp(this.fingers, 0.974);
      this.flame.position.y += 0.089 + 0.008 * Math.cos(4.9 * clock);
      this.flame.material.uniforms.time.value = clock;
      env.hand.position.copy(this.flame.position);
      env.hand.position.y += 0.057;
      // A normalised point source at the fingertips would overexpose the
      // skin before reaching the table. Use a softer inverse-power falloff.
      env.hand.decay = 1.21;
    }
    env.hand.intensity = this.glow * (2.32 + 0.104 * Math.sin(clock * 11.93) + 0.084 * Math.sin(clock * 29.3));
    for (const [id, g] of this.things) {
      const item = dossier[id];
      if (g === object) { g.visible = true; continue; }
      g.position.copy(item);
      if (item.kind === 'object') g.rotation.set(0, 0, 0);
      const hidden = id === 'field' && (hold.drawer ?? 0) < 0.85;
      g.visible = hold.file !== id && !hidden && !hold.collected?.includes(id) && distanceTo(p, item) < 28;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse(o => {
      if (o instanceof T.Mesh && o.parent !== this.paper && o.geometry !== this.env.art.geometry) o.geometry.dispose();
    });
    this.hardware.dispose();
    this.paper.material.dispose();
    this.reverse.dispose();
    this.flame.material.dispose();
    this.rider.dispose();
  }
}
