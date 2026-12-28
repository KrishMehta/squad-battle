import * as T from 'three';

import type { RiderPose } from '../../rider';
import type { Setup } from '../../contracts';
import type { Interior } from '../interior';
import { messGuards, speaking } from '../overheard';
import { heading } from '../space';
import { intel, team, type Name } from '../squad';
import type { Operation } from '../state';
import { watch } from '../watch';
import { Actor, Contacts, person, View, type Identity } from './actor';
import { assembly } from './audience';
import { Brace } from './brace';
import { companion, focus, onWatch } from './gestures';
import { Wardrobe } from './livery';
import { display, judge, leaders, reserve, rivals, speaker } from './presentation';
import { projection, Signets } from './projection';
import type { Testimony } from './witness';

const support: Record<string, Identity> = {
  Nadine: { name: 'Nadine', model: 1, style: 'copper', portrait: 0, height: 0.966 },
  Quinn: { name: 'Quinn', model: 6, style: 'indigo', portrait: 1, height: 0.99 },
  Emery: { name: 'Emery', model: 4, style: 'teal', portrait: 2, height: 1.021 },
  Heaton: { name: 'Heaton', model: 5, style: 'grey', portrait: 3, height: 0.983 }
};
const stature = [1, 1.04, 1.011, 1, 1, 1.028, 1.008, 1, 1];

function identity(name: Name, i: number): Identity {
  const model = intel[name].rider;
  return model < 0 ? support[name] : { name, model, detailed: true, height: stature[i] };
}

function uniform(name: string, i: number): Identity {
  const captain = name === 'Captain';
  const model = [3, 4, 1, 5][i % 4];
  return { name, model, portrait: 7 + (i % 3), style: captain ? 'captain' : 'sentry',
    height: captain ? 1.071 : 1.021 + Math.sin(i * 5.781) * 0.032 };
}

function inMess(actor: Actor, i: number, view: View, contacts: Contacts, dt: number, mouth?: number | false) {
  const pos = messGuards[i];
  const target = focus(messGuards[1 - i]);
  const yaw = heading(pos, target) + (i ? -1 : 1) * 0.435;
  const next = actor.place(view, pos, yaw, dt, contacts);
  if (next < 0) return;
  const t = view.now + i * 3.94;
  const speaks = mouth === undefined ? Math.sin(t * 0.79) > 0.11 : mouth !== false;
  const pose: RiderPose = { state: 'idle' };
  const side = i ? 1 : -1;
  actor.nod = (speaks ? 0.041 : 0.094) * Math.sin(t * 2.1);
  actor.hand(pose, side, side * 0.098, 1.181 + 0.134 * Math.sin(4.1 * t), -0.278, speaks ? 0.792 : 0.352,
    [-side * 0.5, 0.07, -0.74], [0, 1, 0.35], 0.218);
  actor.pose(next, pose, target, mouth ?? speaks, 0.126);
}

/** This layer only reads Operation. The patrol, squad orders, detection
 * and encounter clocks continue to run when a character leaves the view. */
export async function createCast(env: Interior, setup: Setup, player: T.Group) {
  const { scene, engine } = env;
  const root = new T.Group();
  root.name = 'Watch and squad';
  const dress = new Wardrobe(env.art.kit);
  const contacts = new Contacts(root);
  const brace = new Brace(env.root.getObjectByName('Military map')!.position);
  const signets = new Signets(root);
  const view = new View();
  const quality = engine.prefs.quality;
  const roster = watch(setup.seed, setup.mode === 'challenge' || setup.difficulty === 'expert');
  const all: Actor[] = [];
  let audience: Awaited<ReturnType<typeof assembly>>;
  const make = async (details: Identity) => {
    const actor = await person(root, dress, details, quality);
    all.push(actor);
    return actor;
  };
  function dispose() {
    root.removeFromParent();
    for (const actor of all) actor.dispose();
    contacts.dispose();
    signets.dispose();
    audience?.dispose();
    dress.dispose();
    root.clear();
  }
  const companions = team.map((name, i) => make(identity(name, i)));
  const watchmen = roster.map((guard, i) => make(uniform(guard.name, i)));
  const officials = leaders.map(make);
  const competitors = rivals.map(make);
  const mess = messGuards.map((_, i) => make({ name: 'Off duty ' + i, model: i ? 3 : 4, portrait: i + 6, style: 'mess' }));
  const echo = make({ ...support.Quinn, name: 'Projection', ghost: true });
  const jobs = [...companions, ...watchmen, ...officials, ...competitors, ...mess, echo,
    assembly(root, quality, engine.renderer).then(value => audience = value)];
  const failed = (await Promise.allSettled(jobs)).find(result => result.status === 'rejected');
  if (failed) {
    dispose();
    throw failed.reason;
  }
  const mates = await Promise.all(companions);
  const sentries = await Promise.all(watchmen);
  const panel = await Promise.all(officials);
  const speakers = await Promise.all(competitors);
  const pair = await Promise.all(mess);
  const shade = await echo;
  const props = speakers.map((actor, i) => display(actor, dress, i));
  scene.add(root);

  return {
    async costumes(quality: number) {
      await Promise.all(all.filter(a => a.data.detailed).map(a => a.rider.setLowCostume(quality < 3)));
    },
    update(s: Operation, dt: number, camera: T.PerspectiveCamera, witness: Testimony) {
      view.set(dt, camera, engine.prefs.quality);
      contacts.clear();
      contacts.actor(player, 0, 1.48);
      signets.clear();
      const presenting = s.stage === 'present';
      for (const [i, actor] of mates.entries()) {
        if (presenting) {
          reserve(actor, i, s, view, contacts, dt, witness);
          continue;
        }
        const c = s.mates[i];
        const lean = s.plan.set ? 0 : i === 0 ? 0.263 : i === 3 || i === 4 ? 0.206 : 0;
        const p = actor.track.sample(c, s.time, s.aiTime, dt, lean);
        const help = c.order === 'brace' && s.folding ? brace : undefined;
        help?.approach(p, c, s);
        const step = actor.place(view, p, p.yaw, dt, contacts);
        if (step >= 0) companion(actor, c, i, s, step, view.now, help);
        signets.hand(actor, c.name, view.now);
      }
      const voice = speaking(s.line);
      for (const [i, actor] of sentries.entries()) {
        const guard = s.guards[i];
        if (presenting || !guard) {
          actor.hide();
          continue;
        }
        const p = actor.track.sample(guard, s.time, s.aiTime, dt);
        const step = actor.place(view, p, p.yaw, dt, contacts);
        if (step >= 0) onWatch(actor, guard, s, step, view.now + 13.9 * i,
          voice?.speaker === guard.name ? voice.mouth : undefined);
      }
      if (presenting) shade.hide();
      else projection(shade, s, view, dt);
      for (const [i, actor] of panel.entries()) judge(actor, i, s, view, contacts, dt, witness);
      for (const [i, actor] of speakers.entries()) speaker(actor, props[i], i, s, view, contacts, dt);
      const talking = s.line.by === 'Off-duty guards' && s.line.age < s.line.hold;
      for (const [i, actor] of pair.entries()) {
        const mouth = voice?.speaker === 'Off duty ' + i ? voice.mouth : false;
        inMess(actor, i, view, contacts, dt, talking ? mouth : undefined);
      }
      audience.update(view, contacts, s, dt);
      contacts.settle();
    },
    dispose
  };
}
