import * as T from 'three';

import type { Engine } from '../contracts';
import { buildGym } from '../mats/gym';
import { Batch, random, type XYZ } from '../scene/kit';
import type { Point } from '../sim/course';
import { Atelier, Frame, gold, half, oak, walnut } from './craft';
import { portal } from './doors';
import { assemblyHall } from './halls';
import { placeProp } from './joinery';
import { lamps, type Lamp } from './lights';
import { drape, lintel, shell, wall } from './masonry';
import { ceiling, chamber, chambers, doors, openings, props, rooms, rugs, walls, type Chamber, type Opening } from './plan';
import { limit, type Leaves } from './space';

const distanceTo = (r: Chamber, p: Point) => Math.hypot(
  Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1));

// Keep every room intersected by a possible sightline through the open
// doorways. Expand the openings by the maximum reach of the chase camera,
// so standing on a threshold or swapping shoulders never cuts off a room.
const links = new Map<Chamber, { to: Chamber; opening: Opening }[]>();
const holders = new Map<Chamber, Set<Chamber>>();
for (const r of chambers) {
  links.set(r, []);
  holders.set(r, new Set([r]));
}
for (const wall of walls) if (wall.other) holders.get(wall.other)!.add(wall.owner);
for (const o of openings) {
  const dx = o.side ? 0.2 : 0, dz = o.side ? 0 : 0.2;
  const a = chamber(o.x - dx, o.z - dz)!, b = chamber(o.x + dx, o.z + dz)!;
  const owner = chamber(o.x, o.z)!;
  links.get(a)!.push({ to: b, opening: o });
  links.get(b)!.push({ to: a, opening: o });
  holders.get(a)!.add(owner);
  holders.get(b)!.add(owner);
}

class Sightlines {
  rooms = new Set<Chamber>();
  envelopes = new Set<Chamber>();
  doors = new Set<Opening>();
  private margin = 0;
  private chain = new Set<Chamber>();

  update(room: Chamber, player: Point, leaves: Leaves, first: boolean) {
    this.margin = first ? 0.8 : 5;
    this.rooms.clear();
    this.envelopes.clear();
    this.doors.clear();
    this.visit(room, player, leaves, -Infinity, Infinity, 0, 0);
  }

  private visit(room: Chamber, p: Point, leaves: Leaves, low: number, high: number, sx: number, sz: number) {
    this.rooms.add(room);
    this.chain.add(room);
    for (const owner of holders.get(room)!) this.envelopes.add(owner);
    for (const { to, opening: o } of links.get(room)!) {
      if (o.door) {
        this.doors.add(o);
        if (leaves[o.id].open === 0) continue;
      }
      if (this.chain.has(to)) continue;
      const x = o.x - p.x, z = o.z - p.z;
      // A straight ray cannot reverse along either axis. A portal
      // behind every possible camera position cannot be crossed.
      const dx = o.side ? (o.x === room.x1 ? 1 : -1) : 0;
      const dz = o.side ? 0 : (o.z === room.z1 ? 1 : -1);
      if (dx * sx < 0 || dz * sz < 0 || dx * x + dz * z < -this.margin) continue;
      const d = Math.hypot(x, z), radius = o.width / 2 + this.margin;
      if (d <= radius) {
        this.visit(to, p, leaves, low, high, sx, sz);
        continue;
      }
      const spread = Math.asin(radius / d);
      let heading = Math.atan2(x, z);
      if (Number.isFinite(low)) {
        const mid = (low + high) / 2;
        heading = mid + Math.atan2(Math.sin(heading - mid), Math.cos(heading - mid));
      }
      const left = Math.max(low, heading - spread), right = Math.min(high, heading + spread);
      if (left < right) this.visit(to, p, leaves, left, right, dx || sx, dz || sz);
    }
    this.chain.delete(room);
  }
}

function fixture(art: Atelier, parent: T.Group, b: Batch, l: Lamp, r: Chamber) {
  const f = new Frame(b, l.x, l.y, l.z);
  if (l.kind === 'orb') {
    const material = new T.MeshBasicMaterial({ color: 0xc1efff });
    const glow = new T.Mesh(new T.IcosahedronGeometry(0.064, 2), material);
    glow.position.copy(l);
    parent.add(glow);
    const halo = art.halo(parent, [l.x, l.y, l.z], 1.9);
    halo.material = art.glow.clone();
    halo.material.color.set(0x7db9ff);
    return;
  }
  const h = ceiling(r) - l.y;
  f.rod('iron', [0, 0.7, 0], [0, h, 0], 0.022);
  f.ring('iron', 0, 0, 0, 0.51, 0.048, 0xe8a674, true);
  f.ring('brass', 0, -0.04, 0, 0.51, 0.014, gold, true);
  for (let i = 0; i < 8; i++) {
    const x = 0.51 * Math.sin(i * Math.PI / 4), z = 0.51 * Math.cos(i * Math.PI / 4);
    if (!(i % 2)) f.rod('iron', [0, 0.74, 0], [x, 0, z], 0.016);
    f.rod('brass', [x, -0.02, z], [x, 0.09, z], 0.037, gold, 6, 1.61);
    f.rod('paint', [x, 0.08, z], [x, 0.22, z], 0.034, 0xffece6, 6);
    f.rod('ember', [x, 0.22, z], [x, 0.34, z], 0.036, gold, 6, 0.03);
  }
  art.halo(parent, [l.x, l.y + 0.16, l.z], 2.9);
}

function dust() {
  const geometry = new T.BufferGeometry(), rng = random(9123);
  const p = new Float32Array(2200 * 3);
  for (let i = 0; i < p.length; i++) p[i] = rng() - 0.5;
  geometry.setAttribute('position', new T.BufferAttribute(p, 3));
  const material = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float t; varying float power;
      void main() {
        vec3 origin = vec3(20.,9.,20.)*position;
        vec3 p = origin + vec3(sin(origin.z+t*.15)*.38,t*.039,cos(t*.21+origin.x)*.2);
        p = mod(p-cameraPosition+vec3(10.,4.5,10.),vec3(20.,9.,20.))-vec3(10.,4.5,10.);
        power = (.16+.095*sin(t*1.1+origin.z*201.))*(1.-smoothstep(4.,10.,length(p)));
        vec4 eye=viewMatrix*vec4(cameraPosition+p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(4.4/max(.3,-eye.z),1.,3.4);
      }`,
    fragmentShader: `
      varying float power;
      void main(){gl_FragColor=vec4(1.,.8,.61,power*(1.-smoothstep(.18,.5,length(gl_PointCoord-.5))));}`
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function office(root: T.Group, b: Batch, art: Atelier) {
  const f = new Frame(b, 8.64, 12, -116.81, -half);
  for (let i = 0; i < 3; i++) {
    const dx = 4.58 + i * 0.16, dy = 2.87 + i * 0.16;
    const material = i === 1 ? 'brass' : 'timber';
    for (const s of [-1, 1]) {
      f.box(material, s * dx / 2, 2.05, 0.09, 0.099, dy, 0.143, i === 1 ? gold : oak, 0.013);
      f.box(material, 0, 2.05 + s * dy / 2, 0.09, dx + 0.083, 0.104, 0.144, i === 1 ? gold : oak, 0.013);
    }
  }
  f.box('timber', 0, 2.05, 0.055, 4.61, 2.92, 0.109, walnut);
  const field = art.panel(root, art.globe, f.at(0, 2.05, 0.128), 4.5, 2.8125, f.yaw);
  field.name = 'Military map';
  art.globe.emissiveIntensity = 0.16;
  for (const sign of [-1, 1]) {
    const k = sign * 2.116;
    const pin = new T.Group();
    pin.name = sign < 0 ? 'West pin' : 'East pin';
    const batch = new Batch(), arm = new Frame(batch, ...f.at(k, 1.62, 0.124), f.yaw);
    arm.box('brass', 0, 0, 0.064, 0.095, 0.293, 0.066, gold, 0.011);
    arm.ring('brass', 0, -0.083, 0.142, 0.073, 0.012, gold);
    batch.bake(art.kit, pin);
    root.add(pin);
    drape(art, root, b, [sign * 3, 19.49, -127.36], 0, 4.65, 3);
    drape(art, root, b, [sign * 3.95, 18.37, -106.71], Math.PI, 3.38, 3);
  }
  const drawer = new T.Group();
  drawer.name = 'Map drawer';
  const batch = new Batch(), board = new Frame(batch, -5.72, 12.56, -112.29);
  board.box('timber', 0, 0, 0, 0.86, 0.24, 0.26, walnut, 0.009);
  board.box('brass', 0, 0, 0.14, 0.26, 0.074, 0.04, gold);
  board.ring('brass', 0, -0.037, 0.185, 0.074, 0.011, gold);
  board.box('timber', 0, -0.116, -0.28, 0.81, 0.028, 0.73, oak);
  for (const k of [-1, 1]) board.box('timber', k * 0.39, -0.012, -0.28, 0.042, 0.22, 0.73, oak);
  batch.bake(art.kit, drawer);
  root.add(drawer);
}

export class Interior {
  readonly scene = new T.Scene();
  readonly root = new T.Group();
  readonly art: Atelier;
  readonly spaces = new Map<Chamber, { walls: T.Group; objects: T.Group }>();
  readonly portals: ReturnType<typeof portal>[];
  readonly lit = new Map<number, T.Group>();
  readonly motes = dust();
  readonly poolShadow = new T.SpotLight(0xffb478, 0, 14, 1.171, 0.48, 1.8);
  readonly moon = new T.DirectionalLight(0xbad9ff, 2.38);
  readonly fill = new T.HemisphereLight(0x9ac1ff, 0x997459, 0.64);
  readonly hand = new T.PointLight(0x469cff, 0, 6, 1.82);
  readonly pool: T.PointLight[];
  readonly gym: ReturnType<typeof buildGym>;
  private readonly sight = new Sightlines();
  private readonly lightRank = lamps.map((lamp, index) => ({ lamp, index, rank: 0 }));
  private readonly ghostLight = new T.DirectionalLight(0xffdfbd, 0.24);

  constructor(readonly engine: Engine) {
    const { stage, prefs } = engine;
    const { scene, root, moon, ghostLight, poolShadow } = this;
    const art = this.art = new Atelier(stage.kit);
    scene.background = new T.Color(0x13263f);
    scene.fog = new T.FogExp2(0x14243a, 0.0198);
    scene.environment = stage.scene.environment;
    scene.environmentIntensity = 0.105;
    stage.darken(1);
    stage.scene.traverse(child => {
      if (child.name.startsWith('High alpine ridgeline') || child.name === 'Sun and upper cloud vault') {
        const clone = child.clone(false);
        clone.visible = true;
        clone.frustumCulled = child.name !== 'Sun and upper cloud vault';
        scene.add(clone);
      }
    });
    poolShadow.castShadow = prefs.quality > 0;
    poolShadow.shadow.mapSize.setScalar([512, 512, 1024, 1536][prefs.quality]);
    poolShadow.shadow.camera.near = 0.21;
    poolShadow.shadow.bias = -0.00025;
    poolShadow.shadow.normalBias = 0.015;
    poolShadow.shadow.radius = 2.1;
    scene.add(poolShadow, poolShadow.target);
    moon.castShadow = true;
    moon.shadow.mapSize.setScalar([768, 1024, 2048, 3072][prefs.quality]);
    Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 90 });
    moon.shadow.camera.updateProjectionMatrix();
    moon.shadow.bias = -0.00024;
    moon.shadow.normalBias = 0.012;
    moon.shadow.radius = 2.4;
    ghostLight.position.set(-0.47, 0.64, 0.58);
    this.pool = Array.from({ length: prefs.quality === 0 ? 4 : 6 }, () => new T.PointLight(0xffb36d, 1, 13, 1.8));
    scene.add(root, this.motes, moon, moon.target, ghostLight, this.hand, this.fill, ...this.pool);
    this.gym = buildGym(stage.kit, { night: true, rearDoor: true, quality: prefs.quality });
    this.gym.root.position.set(0, 0, 80);
    scene.add(this.gym.root);
    this.portals = doors.map(o => portal(o, art));
    for (const p of this.portals) root.add(p.root);
  }

  build(r: Chamber) {
    if (this.spaces.has(r)) return;
    const envelope = new T.Group(), objects = new T.Group();
    const b = new Batch(), art = this.art;
    this.spaces.set(r, { walls: envelope, objects });
    this.root.add(envelope, objects);
    envelope.name = r.name;
    objects.name = r.id + ' furnishings';
    if (r.id === 'gym') return;
    shell(b, r, envelope, art);
    for (const w of walls) if (w.owner === r) wall(b, w);
    for (const o of openings) if (chamber(o.x, o.z) === r) lintel(b, o, envelope, art);
    if (r.id === 'brief' || r.id === 'lecture') assemblyHall(art, envelope, b, r);
    b.bake(art.kit, envelope);
    for (const prop of props) if (prop.hall === r) placeProp(art, objects, b, prop);
    for (const [x0, x1, z0, z1] of rugs) {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      if (chamber(x, z) !== r) continue;
      const wide = x1 - x0 > z1 - z0;
      art.panel(objects, art.wool, [x, r.base + 0.018, z], wide ? z1 - z0 : x1 - x0,
        wide ? x1 - x0 : z1 - z0, wide ? half : 0, -half);
    }
    if (r.id === 'office') office(objects, b, art);
    if (r.id === 'muster') {
      for (const s of [-1, 1]) {
        drape(art, objects, b, [s * 4.5, 6.89, 92.65], 0, 5.1, 3);
        drape(art, objects, b, [s * 8.88, 5.5, 95.69], 0, 3.64, 1);
      }
    }
    if (r.id === 'brief' || r.id === 'lecture') {
      for (const x of [24, 30, 39, 46]) drape(art, objects, b, [x * Math.sign(r.x0), r.height - 0.81, 68.77], 0, 6.6, x % 4);
    }
    if (r.id === 'academic' || r.id === 'gallery' || r.id === 'walk') {
      for (const x of [-49, -27, -9, 9, 27, 49]) {
        drape(art, objects, b, [x, ceiling(r) - 0.71, r.z0 + 0.71], 0, 3.91, (x + 53) % 4);
      }
    }
    if (r.id === 'court') {
      for (const side of [-1, 1]) for (const z of [3, 21, 39]) drape(art, objects, b,
        [side * 19.79, 7.67, z], -side * half, 4.98, z === 21 ? 3 : 0);
    }
    b.bake(art.kit, objects);
    for (const [i, l] of lamps.entries()) {
      if (l.room !== r.id || !['hall', 'orb'].includes(l.kind)) continue;
      const fixtureRoot = new T.Group();
      fixture(art, fixtureRoot, b, l, r);
      b.bake(art.kit, fixtureRoot);
      objects.add(fixtureRoot);
      this.lit.set(i, fixtureRoot);
    }
  }

  async prepare(at: Point, progress?: (ratio: number) => void) {
    // Build once per session with paint opportunities between precincts.
    const ordered = [...chambers].sort((a, b) => distanceTo(a, at) - distanceTo(b, at));
    for (const [i, r] of ordered.entries()) {
      this.build(r);
      progress?.((i + 1) / chambers.length);
      if (i % 3 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  update(time: number, p: Point, leaves: Leaves, extinguished: number[], planning = false, presentation = false) {
    const r = chamber(p.x, p.z)!;
    const { moon, scene, engine } = this;
    const night = presentation ? 0.58 : planning ? 0.75 : 1;
    engine.stage.darken(night);
    const sky = engine.stage.scene.getObjectByName('Sun and upper cloud vault') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
    sky.material.uniforms.weatherTime.value = time;
    scene.environmentIntensity = presentation ? 0.42 : planning ? 0.22 : 0.115;
    this.fill.intensity = presentation ? 1.41 : planning ? 1.12 : 0.64;
    this.ghostLight.intensity = presentation ? 0.72 : planning ? 0.51 : 0.24;
    const lecture = r.id === 'brief' || r.id === 'lecture';
    const radius = lecture ? 26 : 14;
    if (moon.shadow.camera.right !== radius) {
      Object.assign(moon.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius });
      moon.shadow.camera.updateProjectionMatrix();
    }
    if (lecture) moon.target.position.set((r.x0 + r.x1) / 2, 3, 85);
    else moon.target.position.set(Math.round(p.x), p.y + 1.2, Math.round(p.z));
    moon.position.copy(moon.target.position).add(new T.Vector3(6.94, 13.08, -36));
    this.sight.update(r, p, leaves, engine.prefs.first);
    this.gym.root.visible = this.sight.rooms.has(rooms.gym);
    if (this.gym.root.visible) this.gym.update(time);
    this.motes.material.uniforms.t.value = time;
    for (const [hall, g] of this.spaces) {
      const d = distanceTo(hall, p);
      g.walls.visible = this.sight.envelopes.has(hall);
      g.objects.visible = this.sight.rooms.has(hall) && d < (engine.prefs.quality > 0 ? 51 : 37);
    }
    for (const [i, o] of doors.entries()) {
      const node = this.portals[i];
      node.root.visible = this.sight.doors.has(o);
      if (node.root.visible) node.update(leaves[o.id], time);
    }
    for (const q of this.lightRank) {
      const l = q.lamp;
      const d = (l.x - p.x) ** 2 + (l.z - p.z) ** 2;
      const off = extinguished.includes(q.index);
      q.rank = off ? Infinity : (d + 6) * (l.room === r.id ? 1 : 3.5) / Math.sqrt(l.power);
      const fixture = this.lit.get(q.index);
      if (fixture && fixture.userData.out !== off) {
        fixture.userData.out = off;
        fixture.traverse(obj => {
          if (obj instanceof T.Sprite || (obj instanceof T.Mesh && obj.material === this.art.kit.mat.ember)) obj.visible = !off;
        });
      }
    }
    this.lightRank.sort((a, b) => a.rank - b.rank);
    const shadow = this.poolShadow;
    shadow.intensity = 0;
    for (const [i, point] of this.pool.entries()) {
      const { lamp, rank } = this.lightRank[i];
      point.position.copy(lamp);
      const blue = lamp.kind === 'orb' || lamp.kind === 'window';
      point.color.setHex(blue ? 0x7ccaff : 0xffad64);
      const strength = blue ? 1 : 0.95 + 0.04 * Math.sin(time * 10.77 + lamp.x) + 0.02 * Math.sin(time * 21.73 + lamp.z);
      point.intensity = lamp.power * strength * limit(1 - rank / 55) * (lamp.room === r.id ? 1 : 0.23);
      point.distance = lamp.kind === 'orb' ? 5 : lamp.kind === 'hall' ? 14 : 9;
      if (lamp.kind === 'hall') {
        point.position.y -= 0.21;
        if (shadow.intensity === 0 && lamp.room === r.id && engine.prefs.quality > 0 && rank < 16) {
          shadow.position.copy(point.position);
          shadow.position.y -= 0.09;
          shadow.target.position.set(lamp.x + 0.01, lamp.y - 3.5, lamp.z + 0.01);
          shadow.intensity = 0.82 * point.intensity;
          point.intensity *= 0.27;
        }
      }
    }
  }

  dispose() {
    this.gym.dispose();
    this.root.traverse(o => {
      if (o instanceof T.Mesh && o.geometry !== this.art.geometry) {
        o.geometry.dispose();
        if (o.material instanceof T.MeshBasicMaterial) o.material.dispose();
      }
      if (o instanceof T.Sprite && o.material !== this.art.glow) o.material.dispose();
    });
    this.motes.geometry.dispose();
    this.motes.material.dispose();
    this.moon.shadow.dispose();
    this.poolShadow.shadow.dispose();
    this.art.dispose();
    this.scene.clear();
  }
}
