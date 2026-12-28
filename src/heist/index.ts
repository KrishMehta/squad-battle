import * as T from 'three';

import type { Activity, Engine, Setup } from '../contracts';
import { createRider, type Rider } from '../rider';
import { Atlas } from './atlas';
import { Eyes } from './camera';
import { createCast } from './cast';
import { stairSupport } from './cast/steps';
import { testimony } from './cast/witness';
import { Hands, type Hold } from './hands';
import { heistHud, suspicion } from './hud';
import { dossier, pins } from './intelligence';
import { Interior } from './interior';
import { Mission } from './mission';
import { overheard } from './overheard';
import { vellum } from './paper';
import { chamber } from './plan';
import { outcome } from './presentation';
import { limit } from './space';
import { rolling } from './staves';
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
  const paper = new T.PlaneGeometry(1, 1, 96, 24);
  const corners = paper.attributes.position;
  const original = corners.array.slice();
  wall.geometry = paper;
  const backing = env.art.print('map-lining', () => vellum(512, 320, 106));
  backing.side = T.BackSide;
  const reverse = new T.Mesh(paper, backing);
  wall.add(reverse);
  const at = wall.position.clone();
  const seam = new T.Vector3();
  let replacement: T.Mesh | undefined;
  return (s: Operation, hold: Hold) => {
    drawer.position.z = 0.694 * s.drawer;
    for (const [i, pin] of clamps.entries()) pin.position.y = s.engaged.includes(i) ? 0.258 : 0;
    wall.visible = !s.carrying && s.stage !== 'present';
    reverse.visible = s.folding > 0;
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
    const { curl: ease, pleat, turn } = rolling(s.folding);
    wall.position.copy(at);
    wall.position.x -= 0.71 * ease;
    wall.position.y -= 0.54 * ease;
    if (turn > 0) {
      wall.visible = false;
      hold.reach = undefined;
      hold.takeRoll = { centre: { x: at.x - 0.792, y: at.y - 0.54, z: at.z }, turn };
      return;
    }
    // Fold the top and bottom margins along the survey's eight pairs
    // of horizontal creases. The compact roll fits the brass end caps.
    const length = Math.cos(1.516 * pleat), depth = Math.sin(1.516 * pleat) * 2.8125 / 24;
    // Roll from both staves toward the middle, leaving the paper width
    // constant along the unrolled portion. Each new layer adds thickness.
    for (let i = 0; i < corners.count; i++) {
      const u = original[3 * i], v = original[3 * i + 1];
      const margin = Math.max(0, Math.abs(v) - 1 / 6);
      const back = Math.round(margin * 24) % 2;
      corners.setY(i, v - Math.sign(v) * margin * (1 - length));
      const width = 0.5 * (1 - ease);
      const excess = Math.max(0, Math.abs(u) - width);
      const a = excess * 59;
      const r = 0.019 - 0.008 * excess;
      corners.setX(i, Math.sign(u) * (Math.min(Math.abs(u), width) + Math.sin(a) * r));
      corners.setZ(i, (1 - Math.cos(a)) * r * 4.5 - back * depth);
    }
    corners.needsUpdate = true;
    paper.computeVertexNormals();
    seam.set(wall.position.x, pins[1].y, at.z + (s.player.z > at.z ? 1 : -1) * (1 - ease) * 2.05);
    hold.reach = seam;
    hold.extend = 1;
  };
}

function props(s: Operation): Hold {
  const showing = s.stage === 'present' && (s.page === 'offer' || s.page === 'case' || s.page === 'witness');
  const present = showing && s.selection === 'map';
  const file = s.page === 'inspect' ? s.file : showing && !present ?
    Object.keys(dossier).find(key => dossier[key].submit === s.selection) : undefined;
  return {
    valve: s.valve ? { age: s.time - s.valve.at, frozen: s.valve.frozen } : undefined,
    shutters: { rows: s.shutters.rows, active: s.shutters.phase === 'dark' },
    door: s.lastDoor || undefined, rolling: s.folding > 0, offering: showing,
    passAge: s.passAt !== undefined && !s.page ? s.time - s.passAt : undefined,
    carry: s.carrying && s.stage !== 'present', atlas: s.page === 'map', present, file,
    unfold: s.page === 'offer' ? limit(s.show / 1.34) : 1, reach: s.reach, extend: Math.min(1, s.lift * 3.68),
    pickupAge: s.page === 'inspect' && !s.returnPage ? s.pageTurn : undefined,
    turn: s.angle, incline: s.tilt, zoom: s.zoom, drawer: s.drawer,
    collected: s.items.filter(id => id === 'decree' || dossier[id]?.kind === 'object' || dossier[id]?.submit)
  };
}

export async function createHeist(engine: Engine, setup: Setup, progress: (p: number) => void = () => {}): Promise<Heist> {
  const mission = new Mission(setup, engine.cue, () => engine.checkpoint(), () => engine.prefs.first);
  return heistView(engine, setup, mission, new Eyes(), progress);
}

async function heistView(engine: Engine, setup: Setup, mission: Mission, eyes: Eyes, progress: (p: number) => void): Promise<Heist> {
  const { s } = mission;
  const env = new Interior(engine);
  const { camera } = eyes;
  const { prefs } = engine;
  let rider: Rider | undefined, actors: Awaited<ReturnType<typeof createCast>> | undefined;
  try {
    await env.prepare(s.player, f => progress(f * 0.47));
    rider = await createRider(setup.mode === 'practice' ? setup.rider : 0, false, stairSupport(s.player));
    progress(0.6);
    actors = await createCast(env, setup, rider.group);
    progress(0.9);
  } catch (error) {
    rider?.dispose();
    actors?.dispose();
    env.dispose();
    throw error;
  }
  const cast = actors;
  const hero = rider;
  // Restore the moving gait before the first stair contact is sampled.
  const start = s.player;
  if (start.speed > 0.1 && chamber(start.x, start.z)?.room === 'stairs') {
    hero.update(0.1, { state: start.crouching ? 'crouch' : 'move', speed: start.speed, phase: start.gait });
  }
  const hands = new Hands(env, hero);
  const atlas = new Atlas(env.art, hands.paper, engine.renderer);
  const updateOffice = officeProps(env, atlas);
  function dispose() {
    cast.dispose();
    hands.dispose();
    env.dispose();
    engine.stage.darken(0);
  }

  try {
    const ready = engine.grade.prepare(env.scene, camera, prefs.quality);
    // Upload both wall charts during loading. The office and the exchange
    // can then use the full sheets on the first frame they are visible.
    engine.renderer.initTexture(env.art.globe.map!);
    engine.renderer.initTexture(atlas.classroom().map!);
    env.art.print('empty', () => vellum(774, 1000, 113));
    progress(0.96);
    await ready;
  } catch (error) {
    dispose();
    throw error;
  }

  let age = 0;
  return {
    scene: env.scene, camera, mission, env, atlas,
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
      const witness = presenting ? testimony(s) : undefined;
      const held = props(s);
      if (witness) held.listening = witness.raise;
      const challenge = held.passAge !== undefined && held.passAge < 2.06 && !close;
      const inspection = s.page === 'inspect' ? s.zoom : undefined;
      const { stance, drawBack } = eyes.place(p, prefs, dt, s.leaves, bodies, hero, {
        close, offering: held.offering, checking: challenge, inspection, atlas: held.atlas
      });
      env.update(s.elapsed, p, s.leaves, s.extinguished, planning, presenting);
      updateOffice(s, held);
      hands.pose(stance, s.leaves, held, age <= 0.12 ? 0.125 : dt, s.elapsed, camera, drawBack);
      atlas.update(s);
      cast.update(s, dt, camera, witness);
      engine.grade.render(env.scene, camera, prefs.quality, 0, 1);
    },
    hud() { return heistHud(s, prefs); },
    audio() {
      const r = chamber(s.player.x, s.player.z)!;
      return {
        scene: s.stage === 'present' ? 'presentation' : s.carrying ? 'escape' : s.stage === 'planning' ? 'briefing' : 'heist',
        speech: overheard(s),
        room: r.room, first: prefs.first, speed: s.player.speed, study: r.id === 'office', light: s.player.flame,
        carrying: s.carrying, effort: 1 - s.player.stamina, tension: Math.max(suspicion(s), s.alarm > 0 ? 0.58 : 0)
      };
    },
    get result() { return s.won == null ? undefined : outcome(s); },
    save() { return mission.save(); },
    async refreshQuality(previous, report) {
      // Light uses smaller meshes, fewer lamps and a different crowd atlas.
      // Keep all patrols, orders and the player's live camera intact.
      if ((previous === 0) !== (prefs.quality === 0)) {
        dispose();
        return heistView(engine, setup, mission, eyes, report);
      }
      env.setQuality(prefs.quality);
      if (previous === 3 || prefs.quality === 3) await cast.costumes(prefs.quality);
      return this;
    },
    dispose
  };
}
