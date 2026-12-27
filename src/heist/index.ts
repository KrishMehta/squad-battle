import * as T from 'three';

import type { Activity, Engine, Setup } from '../contracts';
import { createRider, type Rider } from '../rider';
import { Atlas } from './atlas';
import { Eyes } from './camera';
import { createCast } from './cast';
import { Hands, type Hold } from './hands';
import { heistHud, suspicion } from './hud';
import { dossier, pins } from './intelligence';
import { Interior } from './interior';
import { Mission } from './mission';
import { chamber } from './plan';
import { outcome } from './presentation';
import { limit } from './space';
import type { Operation } from './state';

export interface Heist extends Activity {
  mission: Mission;
  atlas: Atlas;
  env: Interior;
  choose(key: string): void;
}

function officeProps(env: Interior, atlas: Atlas) {
  const wall = env.root.getObjectByName('Military map') as T.Mesh<T.PlaneGeometry, T.Material>;
  const drawer = env.root.getObjectByName('Map drawer')!;
  const clamps = ['West pin', 'East pin'].map(name => env.root.getObjectByName(name)!);
  const paper = new T.PlaneGeometry(1, 1, 76, 1);
  const corners = paper.attributes.position;
  const original = corners.array.slice();
  wall.geometry = paper;
  const at = wall.position.clone();
  const seam = new T.Vector3();
  let replacement: T.Mesh | undefined;
  return (s: Operation, hold: Hold) => {
    drawer.position.z = 0.694 * s.drawer;
    for (const [i, pin] of clamps.entries()) pin.position.y = s.engaged.includes(i) ? 0.258 : 0;
    wall.visible = !s.carrying && s.stage !== 'present';
    if (s.recon.fitted && (s.folding > 0 || s.carrying) && !replacement) {
      const copy = atlas.classroom();
      copy.emissiveIntensity = env.art.globe.emissiveIntensity;
      replacement = new T.Mesh(env.art.geometry, copy);
      replacement.name = 'Classroom chart';
      replacement.position.copy(at);
      replacement.position.x += 0.012;
      replacement.quaternion.copy(wall.quaternion);
      replacement.scale.copy(wall.scale);
      wall.parent!.add(replacement);
    }
    if (!wall.visible || !s.folding) return;
    const t = 1 - s.folding / 2.6;
    const ease = t * t * (3 - 2 * t);
    // Roll from both staves toward the middle, leaving the paper width
    // constant along the unrolled portion. Each new layer adds thickness.
    for (let i = 0; i < corners.count; i++) {
      const u = original[3 * i];
      const width = 0.5 * (1 - ease);
      const excess = Math.max(0, Math.abs(u) - width);
      const a = excess * 59;
      const r = 0.019 - 0.008 * excess;
      corners.setX(i, Math.sign(u) * (Math.min(Math.abs(u), width) + Math.sin(a) * r));
      corners.setZ(i, (1 - Math.cos(a)) * r * 4.5);
    }
    corners.needsUpdate = true;
    paper.computeVertexNormals();
    wall.position.copy(at);
    wall.position.x -= 0.71 * ease;
    wall.position.y -= 0.54 * ease;
    seam.set(wall.position.x, pins[1].y, at.z + (s.player.z > at.z ? 1 : -1) * (1 - ease) * 2.05);
    hold.reach = seam;
    hold.extend = 1;
  };
}

function props(s: Operation): Hold {
  const showing = s.stage === 'present' && (s.page === 'offer' || s.page === 'case');
  const present = showing && s.selection === 'map';
  const file = s.page === 'inspect' ? s.file : showing && !present ?
    Object.keys(dossier).find(key => dossier[key].submit === s.selection) : undefined;
  return {
    shutters: { rows: s.shutters.rows, active: s.shutters.phase === 'dark' },
    door: s.lastDoor || undefined, rolling: s.folding > 0, offering: showing,
    carry: s.carrying && s.stage !== 'present', atlas: s.page === 'map', present, file,
    unfold: s.page === 'offer' ? limit(s.show / 1.34) : 1, reach: s.reach, extend: Math.min(1, s.lift * 3.68),
    pickupAge: s.page === 'inspect' && !s.returnPage ? s.pageTurn : undefined,
    turn: s.angle, incline: s.tilt, zoom: s.zoom, drawer: s.drawer,
    collected: s.items.filter(id => dossier[id]?.kind === 'object' || dossier[id]?.submit)
  };
}

export async function createHeist(engine: Engine, setup: Setup, progress: (p: number) => void = () => {}): Promise<Heist> {
  const mission = new Mission(setup, engine.cue, () => engine.checkpoint());
  const { s } = mission;
  const env = new Interior(engine);
  const eyes = new Eyes();
  const { camera } = eyes;
  const { prefs } = engine;
  let rider: Rider | undefined, actors: Awaited<ReturnType<typeof createCast>> | undefined;
  try {
    await env.prepare(s.player, f => progress(f * 0.47));
    rider = await createRider(setup.mode === 'practice' ? setup.rider : 0);
    progress(0.6);
    actors = await createCast(env, setup);
    progress(0.9);
  } catch (error) {
    rider?.dispose();
    actors?.dispose();
    env.dispose();
    throw error;
  }
  const cast = actors;
  const hero = rider;
  const hands = new Hands(env, hero);
  const shade = env.art.shadow(hands.root, [0, 0, 0], 1.4, 1.29);
  const atlas = new Atlas(env.art, hands.paper, env.root.getObjectByName('Military map') as T.Mesh);
  const updateOffice = officeProps(env, atlas);
  let age = 0;
  return {
    camera, mission, env, atlas,
    step(dt, input) { mission.step(dt, input, prefs.recenter); },
    choose(key) { mission.choose(key); },
    render(dt) {
      const p = s.player;
      const planning = s.stage === 'planning', presenting = s.stage === 'present';
      const { domElement } = engine.renderer;
      camera.aspect = domElement.width / domElement.height;
      age += dt;
      const close = !!s.page || !!s.reach || (planning && p.speed < 0.6);
      const bodies = presenting ? [] : [...s.mates, ...s.guards];
      eyes.place(p, prefs, dt, s.leaves, bodies, close, hero);
      env.update(s.elapsed, p, s.leaves, s.extinguished, planning, presenting);
      const held = props(s);
      updateOffice(s, held);
      hands.pose(p, s.leaves, held, age <= 0.12 ? 0.125 : dt, s.elapsed, camera);
      atlas.update(s);
      shade.position.copy(p);
      shade.position.y += 0.036;
      shade.visible = chamber(p.x, p.z)?.room !== 'stairs';
      cast.update(s, dt, camera);
      engine.grade.render(env.scene, camera, prefs.quality, 0, 1);
    },
    hud() { return heistHud(s, prefs); },
    audio() {
      const r = chamber(s.player.x, s.player.z)!;
      return {
        scene: s.stage === 'present' ? 'presentation' : s.carrying ? 'escape' : s.stage === 'planning' ? 'briefing' : 'heist',
        room: r.room, first: prefs.first, speed: s.player.speed, study: r.id === 'office', light: s.player.flame,
        carrying: s.carrying, effort: 1 - s.player.stamina, tension: Math.max(suspicion(s), s.alarm > 0 ? 0.58 : 0)
      };
    },
    get result() { return s.won == null ? undefined : outcome(s); },
    save() { return mission.save(); },
    dispose() { cast.dispose(); hands.dispose(); env.dispose(); engine.stage.darken(0); }
  };
}
