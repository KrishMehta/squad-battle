import * as T from 'three';

import type { Rider, RiderPose } from '../rider';
import type { Grasp } from '../rider/pose';
import { Batch } from '../scene/kit';
import type { Point } from '../sim/course';
import { Frame, gold, half, oak, walnut, type Atelier } from './craft';
import { gloveShadows, holdEdge, paperDepth } from './document-grip';
import { cradle, cup, pickup, pinch, reach } from './hand-contact';
import { Hardware } from './hand-props';
import { dossier, files } from './intelligence';
import type { Interior } from './interior';
import { magelight } from './magelight';
import { eyeHeight, type Player } from './motion';
import { dispatch, stamp, vellum } from './paper';
import { nightPass, passDuration, showPass } from './pass';
import { chamber, floorY } from './plan';
import { shutterBox } from './shutter-box';
import { distance as distanceTo, lerp, limit, relative, trace, type Leaves } from './space';
import { steamValve, type Valve } from './valve';

export interface Hold {
  file?: string;
  pickupAge?: number;
  passAge?: number;
  valve?: Valve;
  door?: string;
  rolling?: boolean;
  takeRoll?: { centre: Point; turn: number };
  turn?: number;
  incline?: number;
  zoom?: number;
  carry?: boolean;
  atlas?: boolean;
  reach?: Point;
  extend?: number;
  unfold?: number;
  listening?: number;
  present?: boolean;
  offering?: boolean;
  drawer?: number;
  collected?: string[];
  shutters?: { rows: number[]; active: boolean };
}

function parcel(art: Atelier, hardware: Hardware) {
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
  const skin = new T.Mesh(new T.CylinderGeometry(0.061, 0.061, 1.042, 48), cover);
  skin.rotation.z = half; skin.rotateY(Math.PI);
  skin.castShadow = skin.receiveShadow = true;
  root.add(skin);
  f.rod('timber', [-0.519, -0.016, 0.058], [0.519, -0.016, 0.058], 0.004, 0xa3654c, 6);
  f.rod('paint', [0.19, 0.001, 0.059], [0.19, 0.001, 0.077], 0.031, 0x99251b, 23);
  f.ring('paint', 0.19, 0.001, 0.077, 0.028, 0.0036, 0xe63328);
  f.ring('brass', 0.19, 0.001, 0.077, 0.021, 0.001, gold);
  for (const s of [-1, 1]) for (const y of [0.003, -0.003]) {
    f.rod('brass', [0.19, y - 0.005, 0.078], [0.19 + s * 0.013, y + 0.006, 0.078],
      0.002, gold, 6, 0.36);
  }
  for (const sign of [-1, 1]) {
    f.rod('timber', [0.515 * sign, 0, 0], [0.64 * sign, 0, 0], 0.047, walnut, 12);
    f.rod('brass', [0.566 * sign, 0, 0], [0.612 * sign, 0, 0], 0.064, gold, 12);
    f.rod('timber', [0.174 * sign, 0, 0], [0.21 * sign, 0, 0], 0.065, 0x8d3b24, 18);
    for (const x of [0.176, 0.206]) f.rod('brass', [x * sign, 0, 0], [(x + 0.003) * sign, 0, 0], 0.066, gold, 24);
  }
  hardware.bake(b, root);
  return root;
}

const deskYaw = (x: number) => x * 0.37 % 0.4 - 0.19;
const grip = (side: number, weight = 1): Grasp => ({
  fingers: [-side * 0.31, 0.68, -0.94], palm: [-side, -0.08, 0.22], curl: 0.3, weight
});

export class Hands {
  readonly root = new T.Group();
  readonly flame = magelight();
  readonly roll: T.Group;
  private readonly pass: T.Group;
  readonly paper: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  private readonly reverse: T.MeshStandardMaterial;
  readonly things = new Map<string, T.Group>();
  private readonly hardware: Hardware;
  private readonly valve?: ReturnType<typeof steamValve>;
  private readonly shutters?: ReturnType<typeof shutterBox>;
  private glow = 0;
  private tucked = 0;
  private reaching = 0;
  private carrying = 0;
  private reading = 0;
  private readonly shadePage: () => void;
  private readonly handBone: T.Object3D;
  private readonly tip: T.Object3D;
  private readonly wrist = new T.Vector3();
  private readonly fingers = new T.Vector3();
  private readonly moving = new T.Vector3();
  private scale = 0;
  private readonly corner = new T.Vector3();
  private readonly aim = new T.Vector3();
  private readonly resting = new T.Quaternion();

  constructor(readonly env: Interior, readonly rider: Rider) {
    const art = env.art;
    this.hardware = new Hardware(art.kit);
    this.roll = parcel(art, this.hardware);
    this.pass = nightPass(art, this.hardware);
    // Balance reflected light against a little transmitted light. The held
    // sheet stays legible beside a candle without changing the wall chart.
    const face = art.scroll.clone();
    face.side = T.FrontSide;
    this.paper = new T.Mesh(new T.PlaneGeometry(1, 1, 64, 10), face);
    this.reverse = art.print('reverse', () => {
      const c = vellum(424, 544, 747);
      stamp(c, 212, 250, 142, '#60291964');
      return c;
    }).clone();
    this.reverse.side = T.BackSide;
    this.shadePage = gloveShadows(rider.group, face, this.reverse);
    this.reverse.emissiveIntensity = 0.19;
    this.paper.add(new T.Mesh(this.paper.geometry, this.reverse));
    this.paper.castShadow = this.paper.receiveShadow = true;
    this.root.name = 'Evidence and gear';
    this.roll.name = 'Military chart roll';
    this.paper.name = 'Held document';
    this.flame.name = 'Lesser magic';
    this.root.add(this.roll, this.paper, this.flame, this.pass);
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
        art.panel(g, mat, [0, 0, 0], 0.323, 0.417, deskYaw(file.x), -half);
        art.shadow(g, [0.012, -0.005, 0.014], 0.53, 0.67);
      } else if (file.kind === 'object') {
        this.hardware.mount(file.id, g);
      } else if (file.id === 'shutters') {
        this.shutters = shutterBox(g, art, this.hardware);
      } else if (file.id === 'pump') {
        this.valve = steamValve(g, art);
      } else if (file.kind === 'decoy') {
        const b = new Batch(), f = new Frame(b, 0, 0, 0);
        f.rod('timber', [0, -0.98, 0], [0, 0.46, 0], 0.04, oak);
        f.rod('brass', [0, 0, 0], [0, 0.33, 0], 0.195, gold, 15, 0.39);
        f.ring('brass', 0, 0.05, 0, 0.18, 0.026, gold, true);
        b.bake(art.kit, g);
      }
    }
    env.scene.add(this.root, rider.group);
  }

  pose(p: Player, leaves: Leaves, hold: Hold, dt: number, clock: number, camera?: T.PerspectiveCamera, drawBack = 0) {
    const { rider, paper, env, roll } = this;
    const r = chamber(p.x, p.z)!;
    const amount = env.engine.prefs.reduced ? 0 : Math.min(1, p.speed / 1.9);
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
      speed, drawBack, slope: Math.atan(gradient), phase: p.gait, stamina: p.stamina, lean: p.lean,
      gazePitch: limit(look, -0.91, 0.68) * 0.85, wind: r.id === 'court' ? 0.72 : 0.14,
      strafe: limit((p.vx * Math.cos(p.yaw) + p.vz * Math.sin(p.yaw)) / 2.3, -1, 1)
    };
    const weight = 1 - Math.exp(-dt * 13);
    const reading = !!hold.file || !!hold.atlas || !!hold.present;
    const file = hold.file ? dossier[hold.file] : undefined;
    const object = file?.kind === 'object' ? this.things.get(file.id) : undefined;
    const carrying = (!!hold.carry || !!hold.takeRoll) && !reading;
    const signal = p.gesture > 0 && !reading;
    if (hold.takeRoll) this.carrying = 1;
    else this.carrying += (Number(carrying) - this.carrying) * weight;
    this.reading += (Number(reading) - this.reading) * weight;
    this.glow += (Number(p.flame && !reading) - this.glow) * weight;
    const chest = relative(p, p.yaw, 0.09 + low * 0.21, 0.35 * p.lean, height - 0.2);
    const eyes = camera ? camera.near < 0.05 : env.engine.prefs.first;
    const lens = eyes ? Math.tan((camera?.fov ?? env.engine.prefs.fov) * Math.PI / 360) : 0.695;
    const aspect = camera?.aspect ?? 1.7;
    const ratio = limit(0.684 / lens, 0.675, 1.44);
    const eye = eyes && camera ? camera.position : relative(p, p.yaw, 0.127 + 0.182 * low - drawBack, 0.42 * p.lean, height);
    const inView = (depth: number, x: number, y: number, pad: number) => {
      const pitch = limit(look, -0.69, 0.42);
      const c = Math.cos(pitch), s = Math.sin(pitch);
      const lift = lens * y;
      const front = relative(eye, p.yaw, depth * (c - s * lift), depth * x * lens * aspect, depth * (s + c * lift));
      const safe = trace(eye, front, leaves, pad);
      return this.moving.copy(eye).lerp(front, safe);
    };
    const litHand = (depth: number) => {
      const x = -Math.min(0.483, 0.262 / (depth * lens * aspect));
      const point = inView(depth, x, -0.743, 0.135).clone();
      // Flush against the desk, lift the palm over the lip instead of
      // pressing it back into the lens.
      const raise = limit((0.268 - point.distanceTo(eye)) / 0.121);
      if (raise > 0) point.lerp(inView(depth, -0.635, 0.058, 0.075), raise);
      return point;
    };
    const sway = Math.cos(p.gait) * 0.023 * amount;
    const breathe = env.engine.prefs.reduced ? 0 : Math.sin(p.breath) * 0.008;

    this.reaching += (Number(!!hold.reach && !reading) - this.reaching) * (1 - Math.exp(-19 * dt));
    const release = carrying && (!!hold.reach || signal);
    this.tucked += (Number(release) - this.tucked) * (1 - Math.exp(-dt * 16));
    roll.visible = carrying;
    if (carrying) {
      const tuck = Math.max(this.tucked, 1 - this.carrying);
      const depth = lerp(0.458, 0.361, tuck) * ratio ** 0.39;
      roll.position.copy(inView(depth, -0.026 - 0.55 * tuck, -0.681 - 0.052 * tuck, 0.113));
      roll.position.y += breathe * 0.46 + sway * 0.47;
      if (hold.takeRoll) {
        const { centre, turn } = hold.takeRoll;
        roll.position.lerp(centre, 1 - turn);
        roll.position.y += Math.sin(Math.PI * turn) * 0.106;
      }
      cradle(roll, pose, p, leaves, this.carrying, tuck, sway, hold.takeRoll?.turn);
    }
    paper.visible = reading && !object;
    const inspecting = !!file && !hold.offering;
    this.scale += ((inspecting ? hold.zoom ?? 0 : 0) - this.scale) * weight;
    const shoulder = !eyes && inspecting ? env.engine.prefs.shoulder : 0;
    // Keep the page inside the reach of the downhill arm. When the
    // rider leans, the shoulders move less than the eye.
    const lean = inspecting ? p.lean : 0;
    const tuck = T.MathUtils.smoothstep(Math.abs(lean), 0.34, 1) * (0.036 + 0.188 * low);
    const turn = inspecting ? hold.turn ?? 0 : 0, tilt = inspecting ? hold.incline ?? 0 : 0;
    const range = file && inspecting ? distanceTo(p, file) : Infinity;
    const take = pickup(hold.pickupAge, range, env.engine.prefs.reduced);
    const t = take?.lift ?? (inspecting && env.engine.prefs.reduced ? 1 : this.reading);
    const twist = take?.twist ?? 1;
    if (take) pose.reach = { amount: take.advance, first: eyes };
    const origin = take && file ? file : chest;
    if (object && file) {
      const depth = hold.offering ? limit(0.393 * ratio ** 0.75 * Math.min(1, 1.76 / aspect), 0.217, 0.483) :
        limit((0.366 - 0.092 * this.scale) * ratio ** 0.71, 0.207, 0.49);
      const xOffset = hold.offering ? -0.646 : -0.238;
      const dx = eyes ? xOffset : (shoulder * 0.074 - 0.08 * lean) / (depth * lens * aspect);
      const target = inView(depth, dx, hold.offering ? -0.192 : 0.055, 0.078);
      const flip = limit(Math.cos(turn) * 2.71, -1, 1);
      target.y += breathe * 0.51;
      object.position.copy(origin).lerp(target, t);
      const angle = hold.offering && eyes ? -0.281 : turn;
      object.rotation.set((1.358 + tilt) * (take ? 1 : t), -p.yaw + angle, 0.124, 'YXZ');
      if (take) {
        object.position.y += 0.143 * Math.sin(t * Math.PI);
        object.quaternion.slerp(this.resting.identity(), 1 - twist);
      }
      const x = file.id === 'key' ? lerp(-0.113, 0.049, (flip + 1) / 2) : flip * (file.id === 'wax' ? 0.061 : 0.084);
      const z = file.id === 'key' ? 0 : lerp(0.062, 0.025, Math.abs(flip));
      pose.rightHand = this.aim.set(x, lerp(0.024, 0.019, twist), lerp(0.062, z, twist))
        .applyQuaternion(object.quaternion).add(object.position);
      pose.rightGrip = { fingers: [-0.22, 1, -0.25], palm: [-1, 0.04, -0.37], curl: 0.63, weight: take?.grasp ?? t };
    } else if (reading) {
      const presentation = !!hold.present;
      const open = presentation ? limit(hold.unfold ?? 1) : 1;
      // Keep the dispatch clear of the controls and the officers in view.
      // The plan is itself a pointing surface in the first-person camera.
      const atlas = hold.atlas && eyes && camera;
      // Draw the far edge towards the reader before a turn exceeds the
      // reach of the outside arm. Projected text size stays the same.
      const slope = Math.sin(turn) ** 2 + Math.max(0, Math.sin(tilt) * Math.cos(turn));
      const reachScale = inspecting ? 1 - (0.241 - 0.07 * this.scale) * T.MathUtils.smoothstep(slope, 0, 0.96) : 1;
      const distance = hold.atlas ? 0.317 : 0.398 - this.scale * 0.066;
      let depth = reachScale * (1 - tuck) * limit(distance * ratio ** 0.746, 0.239, hold.atlas ? 0.334 : 0.438);
      let portion = 0.658 + this.scale * 0.135;
      let dx = aspect > 2 ? -Math.min(0.302, 0.842 / aspect) : -limit(0.431 / aspect, 0.217, 0.342);
      let dy = 0.016 + this.scale * 0.053;
      if (hold.atlas) {
        portion = Math.min(0.674, aspect * 0.317);
        // A wide viewport must not pull the far corner beyond the arm.
        const span = portion * 1400 / 920;
        dx = -Math.min(0.421, 1.023 / aspect);
        const leftRay = lens * (span - dx * aspect);
        const reach = 0.434 - (0.055 + 0.017 * low) * Math.abs(p.lean);
        depth = Math.min(depth, reach / Math.hypot(leftRay, 0.55));
      } else if (presentation) {
        portion = Math.min(0.323, aspect * (0.29 - 0.048 * ratio) / 1.6);
        dx = -Math.min(0.608, 0.348 + 0.55 / aspect);
        dy = -0.126;
      } else if (hold.offering) {
        portion = Math.min(0.441, 0.24 * aspect);
        dx = -Math.min(0.654, 0.34 + 0.677 / aspect);
        dy = -0.031;
      }
      if (eyes && hold.offering) depth = Math.min(depth, (presentation ? 0.373 : 0.333) / (-dx * lens * aspect));
      const display = !eyes && hold.offering;
      const front = inView(depth, eyes ? dx : (shoulder * 0.092 - 0.08 * lean) / (depth * lens * aspect), dy, 0.043);
      if (display) {
        // Turn the submission out to the officers past the selected shoulder.
        const lower = 0.143 * (hold.listening ?? 0);
        front.copy(relative(p, p.yaw, 0.572, 0.123 * env.engine.prefs.shoulder, height + 0.073 - lower));
      }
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
      const fit = Math.min(1, 1.021 / (1 + lens * portion * span));
      let sheetHeight = atlas ? 2 * lens * available * portion : limit(2 * lens * available * portion * fit, 0.12, 0.396);
      if (display) sheetHeight = presentation ? 0.253 : 0.306;
      const pitch = tilt - 0.063 - (take ? 0 : (1 - t) * 1.2);
      if (file && eyes && camera) {
        paper.quaternion.copy(camera.quaternion);
        paper.rotateY(turn).rotateX(pitch).rotateZ(0.016);
      } else {
        paper.rotation.set(limit(look, -0.46, 0.26) + pitch, -p.yaw + turn + shoulder * 0.13, 0.016, 'YXZ');
        if (atlas) paper.quaternion.slerp(camera.quaternion, t);
      }
      let clearance = 1;
      if (inspecting) {
        // A crouching reader can see over a desk even when the lower
        // corners cannot. Fit all four rays, keeping the same screen size.
        for (const x of [-0.387, 0.387]) for (const y of [-0.5, 0.5]) {
          const point = this.corner.set(x * sheetHeight, y * sheetHeight, 0.008).applyQuaternion(paper.quaternion).add(front);
          clearance = Math.min(clearance, trace(eye, point, leaves, 0.026));
        }
        clearance = Math.max(0.26, clearance);
        sheetHeight *= clearance;
        front.lerp(eye, 1 - clearance);
        front.y += (1 - clearance) * sheetHeight * 0.132 * (1 - this.scale);
      }
      const h = take ? lerp(0.417, sheetHeight, t) : sheetHeight;
      const w = h * (file ? 0.774 : presentation ? 1.6 : 1400 / 920);
      paper.position.copy(origin).lerp(front, t);
      if (take && file) {
        paper.position.y += (0.089 + 0.092 * limit((range - 0.78) / 0.48)) * Math.sin(t * Math.PI);
        this.resting.setFromEuler(new T.Euler(-half, deskYaw(file.x), 0, 'YXZ'));
        paper.quaternion.slerp(this.resting, 1 - twist);
      }
      paper.scale.set(w, h, atlas ? Math.min(0.71, available * 2) : 1);
      const source = file ? env.art.print('doc-' + file.id, () => dispatch(file.name, file.author, file.text)) :
        presentation ? env.art.globe : env.art.scroll;
      // Match the flat desk print at contact. Flex the free corners and
      // bring in the warm transmitted light once the sheet leaves the desk.
      const flex = take ? Math.min(1, t * 3.6) : 1;
      paper.material.color.set(0x897f77).lerp(source.color, 1 - flex);
      paper.material.emissive.set(0xfff8f2).lerp(source.emissive, 1 - flex);
      paper.material.emissiveIntensity = lerp(source.emissiveIntensity, 0.54, flex);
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
        pos.setZ(i, paperDepth(x, y, clock) * flex + radius * (1 - Math.cos(a)));
      }
      pos.needsUpdate = true;
      paper.geometry.computeVertexNormals();
      // Slide the open hand under the bottom edge as the page turns.
      for (const side of [-1, 1]) {
        const x = side * edge * w * lerp(0.881, presentation ? 1.025 : 1.091, twist);
        const fraction = side > 0 ? 0.321 : atlas ? 0.416 : 0.281;
        const y = -h * (hold.offering && file ? 0.446 : lerp(0.494, fraction + (1 - clearance) * 0.171, twist));
        const z = lerp(0.011, side < 0 ? 0.021 : 0.005 + 0.026 * (1 - open), twist);
        const target = new T.Vector3(x, y, z);
        const fingers = grip(side, side > 0 ? take?.grasp ?? t : take?.support ?? t);
        if (side < 0) {
          fingers.fingers = [0.27, 0.55, -0.91];
          fingers.thumb = [-0.16, 0.21, -0.36];
        }
        holdEdge(paper, rider.group.quaternion, clock, side, Math.min(t, twist, open), rider.body === 'm', target, fingers);
        target.applyQuaternion(paper.quaternion).add(paper.position);
        if (side > 0) { pose.rightHand = target; pose.rightGrip = fingers; }
        else { pose.leftHand = target; pose.leftGrip = fingers; }
      }
    } else {
      // Keep the supplied locomotion on the backswing. Only the leading
      // hand comes into the periphery on a stride or a low approach.
      const run = limit((speed - 2.4) / 1.85);
      const guarded = Math.max(run, low * limit(speed / 1.09));
      if (guarded && !carrying && !env.engine.prefs.reduced) {
        const step = Math.cos(p.gait + 0.47 * run);
        const side = step > 0 ? 1 : -1;
        const lift = limit((Math.abs(step) - 0.25) / 0.75);
        const weight = guarded * lift * lift * (3 - 2 * lift) * limit((look + 1.16) * 3) * limit((0.74 - look) * 4);
        const hand = inView((0.37 + 0.045 * lift) * ratio ** 0.31, side * 0.463, -0.87 + 0.067 * lift, 0.134).clone();
        const grasp: Grasp = {
          fingers: [-0.24 * side, 0.28 + run * 0.28, -0.83], palm: [-0.861 * side, -0.19, -0.11],
          curl: 0.35 + 0.448 * run, weight
        };
        if (side > 0) { pose.rightHand = hand; pose.rightGrip = grasp; }
        else { pose.leftHand = hand; pose.leftGrip = grasp; }
      }
      if (this.glow > 0.035 && !carrying) {
        let depth = (0.404 + sway * 0.63) * ratio ** 0.48;
        if (hold.rolling && hold.reach) depth = limit(hold.reach.x - eye.x - 0.23, 0.164, depth);
        const left = litHand(depth);
        left.y += 0.49 * breathe + 0.28 * sway;
        pose.leftHand = left;
        pose.leftGrip = cup(this.glow);
      }
      if (signal) {
        const progress = limit(1 - p.gesture / 0.94);
        const raise = Math.sin(Math.PI * progress);
        const sweep = Math.sin(Math.PI * 2 * progress);
        const depth = (0.371 + 0.037 * raise) * ratio ** 0.46;
        pose.rightHand = inView(depth, 0.431 + 0.112 * sweep, -0.529 + 0.304 * raise, 0.112);
        pose.rightGrip = {
          fingers: [-0.156 + 0.38 * sweep, 0.92, -0.4], palm: [0.13, -0.28, -0.94],
          curl: 0.108 + 0.37 * (1 - raise), weight: limit(raise * 1.47)
        };
      }
      if (hold.reach) reach(pose, p, chest, hold, leaves, Math.min(1, this.reaching * 1.14, hold.extend ?? 1), eyes);
    }
    if (take) pinch(pose, p, take, p.flame && !object ? litHand(0.404 * ratio ** 0.48) : undefined);
    const age = hold.passAge ?? Infinity;
    this.pass.visible = age >= 0 && age < passDuration && !reading && !hold.reach && !signal && !carrying;
    if (this.pass.visible) showPass(this.pass, pose, p, age, inView, lens, aspect, eyes, env.engine.prefs.shoulder);
    rider.update(dt, pose);
    if (paper.visible) this.shadePage();
    this.flame.visible = this.glow > 0.035;
    if (this.flame.visible) {
      this.handBone.getWorldPosition(this.wrist);
      this.tip.getWorldPosition(this.fingers);
      this.flame.position.copy(this.wrist).lerp(this.fingers, carrying ? 0.89 : 0.786);
      const tip = hold.takeRoll ? 1 - hold.takeRoll.turn : 0;
      if (carrying) this.flame.position.copy(relative(this.flame.position, p.yaw, -0.019, -0.091 * tip));
      this.flame.position.y += (carrying ? 0.143 - 0.062 * tip : 0.099) + 0.008 * Math.cos(4.9 * clock);
      this.flame.material.uniforms.time.value = clock;
      this.flame.material.uniforms.power.value = this.glow;
      env.hand.position.copy(this.flame.position);
      env.hand.position.y += 0.074;
      env.hand.color.set(0x3387ff);
      // A normalised point source at the fingertips would overexpose the
      // skin before reaching the table. Use a softer inverse-power falloff.
      env.hand.decay = 1.21;
    }
    env.hand.intensity = this.glow * (1.934 + 0.104 * Math.sin(clock * 11.93) + 0.084 * Math.sin(clock * 29.3));
    if (this.pass.visible && !this.flame.visible) {
      // Warm bounce from the pass lights the guard's face beneath the visor.
      const reflection = Math.sin(Math.PI * limit(age / passDuration));
      env.hand.position.copy(relative(this.pass.position, p.yaw, 0.068, -0.176, 0.102));
      env.hand.color.set(0xffd5a2);
      env.hand.decay = 1.14;
      env.hand.intensity = 0.197 * Math.min(1, 1.67 * reflection);
    }
    if (reading && !this.flame.visible) {
      // A little light reflected from the vellum reaches the leather.
      env.hand.position.copy(object ? relative(object.position, p.yaw, -0.183, 0.035, -0.076) :
        relative(paper.position, p.yaw, -0.15, 0, -0.063));
      env.hand.color.set(0xffdbad);
      env.hand.decay = 1.27;
      env.hand.intensity = object ? 0.134 : 0.239;
    }
    if (hold.shutters) {
      this.shutters?.update(hold.shutters.rows, hold.shutters.active, env.engine.prefs.reduced ? 1 : dt);
    }
    for (const [id, g] of this.things) {
      const item = dossier[id];
      if (g === object) { g.visible = true; continue; }
      g.position.copy(item);
      if (item.kind === 'object') g.rotation.set(0, 0, 0);
      const hidden = id === 'field' && (hold.drawer ?? 0) < 0.85;
      g.visible = hold.file !== id && !hidden && !hold.collected?.includes(id) && distanceTo(p, item) < 28;
    }
    this.valve?.update(hold.valve, env.engine.prefs.reduced);
  }

  dispose() {
    this.valve?.dispose();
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
