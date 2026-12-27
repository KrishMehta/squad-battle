// A controller for tests. It can read the run, push sticks, tap a control or
// choose a visible command. It never writes to the simulation or moves a body.
import type { Action } from '../src/contracts';
import { target } from '../src/heist/focus';
import { dossier, pins, podium, warMap, type Submission } from '../src/heist/intelligence';
import { Navigator } from '../src/heist/navigation';
import { byDoor, chamber, spot } from '../src/heist/plan';
import { angle, distance, heading, limit } from '../src/heist/space';
import type { Operation } from '../src/heist/state';

export type Pilot = {
  ticks: number; x?: number; y?: number; dx?: number; dy?: number; held?: Action[]; pressed?: Action[];
  choose?: string; frame?: string;
};
export interface Journey {
  route?: 'west' | 'east' | 'centre' | 'steel';
  objective?: Submission;
  style?: 'quiet' | 'run' | 'scout';
  read?: boolean;
  diversion?: boolean;
  exit?: 'centre' | 'same' | 'east' | 'west';
}

export function* heistPlayer(get: () => Operation, options: Journey = {}): Generator<Pilot> {
  const objective = options.objective ?? (options.route === 'steel' ? 'steel' : 'map');
  const route = options.route ?? (objective === 'steel' || objective === 'convoy' ? 'east' : 'west');
  const quiet = (options.style ?? 'quiet') === 'quiet';
  const fast = options.style === 'run';
  const study = options.read ?? false;
  const expert = get().difficulty === 'expert';
  const delay = (seconds: number, frame?: string): Pilot => ({ ticks: Math.max(1, Math.round(seconds * 120)), frame });
  const key = (button: Action, frame?: string): Pilot => ({ ticks: 3, pressed: [button], frame });
  const choose = (id: string, frame?: string): Pilot => ({ ticks: 3, choose: id, frame });
  const player = () => get().player;
  const require = (ok: unknown, issue: string) => {
    if (ok) return;
    const s = get();
    throw Error([issue, 'at', s.player.x.toFixed(1), s.player.z.toFixed(1), 'clock', s.time.toFixed(2),
      'page', s.page, 'target', target(s)?.id, s.line.line, s.tip, s.won === false ? s.end : ''].join(' '));
  };
  const papers = (id: string) => study ? Math.max(4, dossier[id].text.split(/\s+/).length / 3) : 1.43;
  function* look(x: number, z: number, pitch = -0.087) {
    const d = angle(heading(player(), { x, z }) - player().yaw);
    const ticks = Math.max(10, Math.ceil(Math.abs(d) * 30));
    yield { ticks, dx: d / ticks, dy: (pitch - player().pitch) / ticks } as Pilot;
  }
  function* go(x: number, z: number, hurry = false, forceLow = false) {
    const nav = new Navigator(get().leaves);
    const goal = spot(x, z);
    let blocked = 0, prev = 1000;
    let course = nav.path(player(), goal);
    require(course.length, 'Cannot reach ' + x + ' ' + z);
    for (let j = 0; j < 2000 && distance(player(), goal) > 0.27; j++) {
      const p = player();
      const s = get();
      require(!s.page && s.won == null, 'Crossing ' + x + ' ' + z);
      while (course.length > 1 && distance(p, course[0]) < 0.37) course.shift();
      const aim = course.length > 1 ? course[0] : goal;
      const left = distance(aim, p), d = distance(goal, p);
      const region = chamber(p.x, p.z);
      const low = forceLow || quiet && p.z < -15 && !hurry;
      const sprint = !low && (fast || hurry || s.marked > 0) && d > 2.6 && left > 1.7;
      const k = angle(heading(p, aim) - p.yaw);
      const pitch = region?.room === 'stairs' ? (aim.z < p.z ? 0.14 : -0.31) : -0.086;
      const ticks = left < 2 ? 6 : 12;
      const dx = limit(k, -0.056 * ticks, 0.056 * ticks) / ticks;
      const held: Action[] = sprint ? ['run'] : [];
      const pressed: Action[] = low !== p.crouching ? ['crouch'] : [];
      const speed = limit(d * 1.34, 0.24, 1);
      const turn = k - dx * ticks / 2;
      yield { ticks, dx, dy: limit(pitch - p.pitch, -0.13, 0.13) / ticks, held, pressed,
        x: Math.sin(turn) * speed, y: Math.cos(turn) * speed } as Pilot;
      if (Math.abs(prev - d) < 0.002) blocked++;
      else blocked = 0;
      prev = d;
      if (blocked === 8) {
        nav.refresh();
        course = nav.path(player(), goal);
      }
      if (blocked > 22 || j === 1999) require(false, 'Stuck going to ' + x + ' ' + z);
    }
    yield delay(0.22);
  }
  function* read(id: string, retrieve = false) {
    const file = dossier[id];
    if (!retrieve) yield* go(file.x, file.z + 1.29);
    if (player().crouching && file.y - player().y > 1.1) {
      yield key('crouch');
      yield delay(0.27);
    }
    yield* look(file.x, file.z, retrieve ? -0.06 : -0.51);
    if (retrieve) {
      yield* order('Rhiannon');
      for (let i = 0; i < 60 && !get().page; i++) yield delay(0.12);
    } else yield key('use');
    require(get().page === 'inspect' && get().file === id, 'Could not read ' + id);
    yield delay(papers(id), 'file-' + id);
    if (get().page === 'inspect') yield choose('back');
  }
  function* members() {
    yield key('signal');
    if (get().page === 'orders') yield choose('back');
    require(get().page === 'members', 'Expected the squad menu');
  }
  function* order(name: string, staged = false) {
    yield* members();
    yield choose('select/' + name);
    yield choose(staged ? 'order/stage' : 'order/cast');
    // If the patrol is already out of range, Imogen declines the order.
    if (name === 'Imogen' && get().page === 'orders') yield choose('resume');
    require(get().page === '', 'Order ' + name);
  }
  function* together(...names: string[]) {
    for (const name of names) yield* order(name, true);
    yield* members();
    yield choose('release', 'concert-' + names.join('-'));
  }
  function* door(id: string, side = 1, dash = false) {
    const o = byDoor[id];
    const dx = o.side ? side : 0, dz = o.side ? 0 : side;
    yield* go(o.x + dx * 1.46, o.z + dz * 1.46, dash);
    yield* look(o.x, o.z, -0.15);
    const state = () => get().leaves[id];
    if (Math.abs(state().open) < 0.6) {
      require(target(get())?.door === id, 'Missed ' + id);
      if (o.lock === 'ward' && !state().released && chamber(player().x, player().z)?.id !== 'office') {
        if (id === 'private' || id === 'office') {
          yield* members();
          yield choose('regroup');
          if (id === 'office') yield* together('Nadine', 'Ridoc');
          else yield* together('Nadine');
          for (let i = 0; i < 80 && !get().slack[id]; i++) yield delay(0.12);
          require(get().slack[id], 'Nadine missed the ' + id + ' ward');
        }
        yield key('use');
        require(get().page === 'ward', 'Expected ward at ' + id);
        yield delay(study ? 6 : 0.5, 'ward');
        for (let i = 0; i < 3 && get().page === 'ward'; i++) {
          if (i < get().wards[id].help) continue;
          yield choose('ring' + i);
          for (let j = 0; j < 12 && get().page === 'ward'; j++) {
            const w = get().wards[id];
            const n = (w.targets[i] - w.ticks[i] + 12) % 12;
            if (n === 0) break;
            yield choose(n < 7 ? 'cw' : 'ccw');
            yield delay(study ? 0.83 : 0.118);
          }
        }
        require(state().released, 'Ward resisted at ' + id);
      }
      if (o.alarm && !state().muted && !fast) {
        yield key('peek');
        yield delay(0.62, 'peek-' + id);
      }
      // The captain can unlock the door from the far side as we peek.
      if (Math.abs(state().goal) < 0.66) yield key('use');
      yield delay(0.53, 'door-' + id);
      yield delay(0.64);
      require(Math.abs(state().open) > 0.69, 'Door did not open ' + id);
    }
    yield* go(o.x - dx * 1.62, o.z - dz * 1.62, dash);
  }
  function* roll() {
    yield* go(5.08, -116.81);
    yield* look(warMap.x, warMap.z, 0.095);
    yield delay(1, 'chart');
    yield key('use');
    for (const j of [8, 7, 6]) {
      yield delay(study ? 8 : 0.47, 'trace-' + j);
      yield choose('post/' + j);
    }
    yield choose('proof/0');
    for (const [i, pin] of pins.entries()) {
      yield* go(7.01, pin.z);
      yield* look(pin.x, pin.z, 0.02);
      yield key('use');
      yield delay(1, 'pin-' + i);
    }
    yield* go(7.09, -116.81);
    yield* look(warMap.x, warMap.z, 0.09);
    yield* members();
    yield choose('regroup');
    yield delay(2);
    yield key('use');
    yield delay(3.2, 'roll');
    require(get().carrying, 'No chart');
  }
  function* helpCarry() {
    if (get().carrying) yield* together('Rhiannon', 'Emery');
    else yield* order('Emery');
  }
  function* present() {
    yield* go(34, 76.14, true);
    yield* look(podium.x, podium.z, -0.28);
    yield key('use');
    require(get().page === 'lectern', 'No submission');
    yield choose('submit/' + objective);
    for (let i = 0; i < 4; i++) {
      yield delay(study ? 6 : 1.5, 'speaker-' + i);
      yield choose('next');
    }
    yield delay(study ? 5 : 2.4, 'reveal');
    yield choose('offer');
    const answers = { map: [1, 0, 2], garrison: [1, 0], convoy: [2, 1], seal: [0], steel: [1] };
    for (const i of answers[objective]) {
      yield delay(study ? 4.6 : 1.1, 'argument-' + i);
      yield choose('answer/' + i);
    }
    yield delay(study ? 8 : 2.5, 'decision');
    yield choose('conclude');
  }
  yield delay(study ? 25 : 1.5, 'table');
  yield key('use');
  for (let i = 0; i < 5 && get().plan.target !== objective; i++) yield choose('target');
  if (route === 'east' || route === 'steel') { yield choose('entry'); yield choose('entry'); }
  if (route === 'centre') yield choose('entry');
  const escape = options.exit && options.exit !== 'same' ? options.exit : route;
  if (route === 'centre' || escape === 'centre') yield choose('backup');
  if (escape === 'east') yield choose('exit');
  if (escape === 'west') { yield choose('exit'); yield choose('exit'); }
  yield choose('roster');
  if (route === 'centre') {
    yield choose('role/Ridoc');
    yield choose('role/Ridoc');
    yield choose('role/Heaton');
  }
  yield delay(study ? 8 : 0.41, 'roster');
  yield choose('back');
  yield choose('map');
  yield delay(study ? 8 : 0.53, 'plan');
  yield choose('back');
  yield choose('deploy');
  if (route === 'west') {
    yield* go(-3, 96.18);
    yield* go(-35, 70.03);
    yield* door('library');
    yield* read('register');
    yield* go(-44, 18.36);
    yield* read('key');
    yield* door('west');
    yield* go(-44, -29.22);
    yield* door('records');
    yield* look(-52, -45.6, -0.06);
    yield* order('Quinn');
    yield* go(-35.5, -48.7);
    yield* read('wax', true);
    if (objective === 'seal') {
      yield* door('records', -1, true);
      yield* door('west', -1, true);
      yield* door('library', -1, true);
      return yield* present();
    }
    yield* go(-42.9, -55.6);
    yield* look(-47, -51);
    yield* order('Imogen');
    yield* read('knots', true);
    yield* door('spiral', 1, true);
    yield* go(-47, -84);
    yield* go(-38, -96.14);
    yield* look(-52, -103, -0.045);
    yield* order('Quinn');
    yield* door('aides');
    yield* read('stamp');
    yield* door('lobby', -1);
    yield* door('private', -1);
  } else if (route === 'east' || route === 'steel') {
    yield* go(34, 64);
    yield* door('armoury');
    yield* read('clasp');
    if (objective === 'steel') {
      yield* door('armoury', -1);
      return yield* present();
    }
    yield* read('decree');
    yield* read('watchlist');
    yield* go(32, -1.83);
    yield* look(32, -3.28, -0.5);
    yield key('use');
    yield* door('east');
    yield* go(44, -34);
    yield* door('dispatch');
    yield* read('convoy');
    if (objective === 'convoy') {
      yield* door('dispatch', -1, true);
      yield* door('east', -1, true);
      yield* door('armoury', -1, true);
      return yield* present();
    }
    yield* read('requisition');
    yield* door('servants');
    yield* go(40, -97);
    yield* door('signal');
    yield* read('chimes');
    yield* door('passage');
    yield* door('cloak');
  } else {
    yield* go(3, 96);
    yield* go(0, 49);
    yield* members();
    yield choose('regroup');
    yield* go(4.25, 20);
    yield* go(0, -12);
    if (expert) {
      yield* go(0, -29.9);
      yield* look(0, -38, 0.12);
      yield* order('Imogen');
    }
    yield* go(0, -42.45);
    yield* look(0, -44, -0.17);
    yield* together('Sawyer', 'Liam');
    for (let i = 0; i < 50 && !get().leaves.guard.released; i++) yield delay(0.12);
    yield* door('guard');
    if (expert) {
      yield* look(9, -48, -0.08);
      yield* together('Quinn', 'Heaton');
    }
    yield* read('shift');
    if (expert) {
      yield* look(6, -47, 0.025);
      yield* order('Imogen');
    }
    yield* go(0, -96.4);
    if (expert) {
      yield* look(18, -101, -0.06);
      yield* order('Quinn');
    } else if (study) {
      yield* look(0, -84, -0.23);
      yield* order('Imogen');
    }
    yield* door('office');
  }
  yield key('light');
  yield* go(0, -116.52);
  yield* look(0, -125, -0.09);
  yield delay(1.6, 'in-office');
  yield* read('official');
  yield* read('sealed');
  yield* go(-5.72, -110.87);
  yield* look(-5.72, -112.2, -0.68);
  yield key('use');
  yield delay(1.1, 'drawer');
  yield key('use');
  require(get().file === 'field', 'No field return');
  yield delay(papers('field'), 'return');
  yield choose('back');
  if (objective === 'map') yield* roll();
  yield key('light');
  if (escape === 'west') {
    yield* door('private', 1, true);
    yield* door('lobby', 1, true);
    yield* look(-38, -106, -0.26);
    yield* helpCarry();
    for (let i = 0; i < 32 && get().carrying && !get().assist; i++) yield delay(0.12);
    yield* door('aides', -1, true);
    yield* go(-38, -90, true);
    yield* door('spiral', -1, true);
    yield* door('records', -1, true);
    yield* door('west', -1, true);
    yield* door('library', -1, true);
  } else if (escape === 'east') {
    yield* door('cloak', -1, true);
    yield* door('passage', -1, true);
    yield* door('signal', -1, true);
    yield* go(40, -84, true);
    yield* look(40, -72, -0.48);
    yield* helpCarry();
    yield* door('servants', -1, true);
    if (get().carrying && options.diversion) {
      yield* look(25, -68, -0.067);
      yield* order('Quinn');
      yield* go(43, -57, true);
      yield* go(40, -45.7, true);
      yield* look(40, -38);
      yield* order('Imogen');
      yield* go(40, -43, false, true);
    } else yield* door('dispatch', -1, true);
    yield* door('east', -1, true);
    yield* door('armoury', -1, true);
  } else {
    yield* look(0, -106, -0.15);
    yield* helpCarry();
    if (!expert && get().carrying) {
      yield* go(1, -112, true);
      yield* look(0, -106);
      yield* order('Imogen');
    }
    yield* door('office', -1, true);
    if (expert) {
      yield* go(0, -97, true);
      yield* look(0, -88, -0.19);
      yield* order('Imogen');
    }
    // Rally on the stair before the sprint through the officers’ gate.
    yield* go(0, -78, true);
    yield* look(-4, -68, -0.1);
    yield* order('Heaton');
    for (let i = 0; i < 32 && get().mates.some(c => c.name === 'Heaton' && c.order === 'cast'); i++) yield delay(0.12);
    if (study && route === 'east') {
      yield* go(3.4, -66, true);
      yield* look(-14, -60, 0.07);
      yield key('throw', 'stone');
    }
    yield* door('guard', -1, true);
    yield* go(0, -5, true);
    yield* go(4.46, 18, true);
    yield* go(0, 57, true);
  }
  yield* present();
}
