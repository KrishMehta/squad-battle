// A controller for tests. It can read the run, push sticks, tap a control or
// choose a visible command. It never writes to the simulation or moves a body.
import type { Action } from '../src/contracts';
import { blockingDoor, target } from '../src/heist/focus';
import { dossier, pins, podium, warMap, type Submission } from '../src/heist/intelligence';
import { head, visibleToPlayer } from '../src/heist/motion';
import { Navigator } from '../src/heist/navigation';
import { pageFor } from '../src/heist/pages';
import { byDoor, chamber, spot } from '../src/heist/plan';
import { angle, distance, heading, limit } from '../src/heist/space';
import { mate, ready, team, waiting } from '../src/heist/squad';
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
  recon?: boolean | 'private'; // Cross the gallery, or take the private rooms on the top floor.
  lamps?: boolean;
  watchValve?: boolean;
  observeCrossing?: number;
  observeGallery?: number;
  readingWpm?: number;
  diversion?: boolean;
  exit?: 'centre' | 'same' | 'east' | 'west';
}

export function* heistPlayer(get: () => Operation, options: Journey = {}): Generator<Pilot> {
  const recon = options.recon;
  const lamps = options.lamps;
  const readingWpm = options.readingWpm ?? 180;
  if (!Number.isFinite(readingWpm) || readingWpm <= 0) throw Error('Invalid reading speed');
  if (recon) options = { route: 'east', style: 'quiet', read: true, exit: 'east' };
  const objective = options.objective ?? (options.route === 'steel' ? 'steel' : 'map');
  const route = options.route ?? (objective === 'steel' || objective === 'convoy' ? 'east' : 'west');
  const quiet = (options.style ?? 'quiet') === 'quiet';
  const fast = options.style === 'run';
  const study = options.read ?? false;
  const expert = get().difficulty === 'expert';
  const delay = (seconds: number, frame?: string): Pilot => ({ ticks: Math.max(1, Math.round(seconds * 120)), frame });
  const key = (button: Action, frame?: string): Pilot => ({ ticks: 3, pressed: [button], frame });
  const choose = (id: string, frame?: string): Pilot => ({ ...delay(recon ? 0.45 : 0.025, frame), choose: id });
  const player = () => get().player;
  const require = (ok: unknown, issue: string) => {
    if (ok) return;
    const s = get();
    throw Error([issue, 'at', s.player.x.toFixed(1), s.player.z.toFixed(1), 'clock', s.time.toFixed(2),
      'page', s.page, 'target', target(s)?.id, s.line.line, s.tip, s.won === false ? s.end : ''].join(' '));
  };
  // Count the new text. Revisit a screen only to inspect changed information.
  const seconds = (text: string) => text.split(/\s+/).length * 60 / readingWpm;
  const papers = (id: string) => study ? Math.max(4, seconds(dossier[id].text)) : 1.43;
  function consider(frame: string, controls = false, hint = false) {
    const page = pageFor(get());
    if (!page) throw Error('Expected a prompt for ' + frame);
    const text = [page.heading, page.body, hint && page.hint,
      ...(controls ? page.choices.flatMap(a => [a.label, a.detail]) : [])].filter(Boolean).join(' ');
    return delay(seconds(text), frame);
  }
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
    if (recon) require(get().page === 'inspect', 'Interrupted reading ' + id);
    if (get().page === 'inspect') yield choose('back');
  }
  function* members() {
    yield key('signal');
    if (get().page === 'orders') yield choose('back');
    require(get().page === 'members', 'Expected the squad menu');
    if (recon) yield delay(1.25); // Locate the cadet and check readiness.
  }
  function* order(name: string, staged = false) {
    yield* members();
    yield choose('select/' + name);
    if (recon) yield delay(0.8);
    if (!ready(mate(get(), name))) {
      yield choose('resume');
      return;
    }
    yield choose(staged ? 'order/stage' : 'order/cast');
    // If the patrol is already out of range, Imogen declines the order.
    if (name === 'Imogen' && get().page === 'orders') yield choose('resume');
    require(get().page === '', 'Order ' + name);
  }
  function* together(...names: string[]) {
    for (const name of names) yield* order(name, true);
    if (!waiting(get()).length) return;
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
        if (id === 'private' || id === 'office' || recon) {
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
      if (blockingDoor(get(), o)) {
        // Back out of the arc when the guard pushes from the other side.
        yield { ticks: 120, y: -1, frame: 'clear-' + id };
      }
      yield delay(0.64);
      require(Math.abs(state().open) > 0.69, 'Door did not open ' + id);
    }
    yield* go(o.x - dx * 1.62, o.z - dz * 1.62, dash);
  }
  function* consultSquad() {
    yield consider('briefing', true, true);
    yield choose('leads');
    yield consider('leads', true, true);
    // Ask each adviser. Keep Ridoc and Heaton close for the latch and the relief order.
    for (const name of team) {
      yield choose('council/' + name);
      yield consider('advice-' + name, false, true);
      if (name === 'Ridoc') yield choose('role/Ridoc');
      if (name === 'Ridoc' || name === 'Heaton') yield choose('role/' + name);
    }
    yield choose('back');
    yield choose('lead/all');
  }
  function* lampPassage() {
    yield* door('library');
    yield* read('register');
    yield* go(-44, 18.36);
    yield* read('key');
    const f = dossier.shutters;
    yield* go(f.x, f.z + 1.26);
    yield* look(f.x, f.z, -0.36);
    yield delay(0.8, 'shutter-box');
    yield key('use');
    require(get().page === 'shutters', 'Lamp board not open');
    yield consider('lamp-board', true, true);
    // Cover the service stair and Dispatch on the way back. Leave the
    // command floor lit so the spring holds until the squad is clear.
    for (const i of [0, 1]) {
      for (let j = 0; j < 3; j++) yield choose('row/' + i);
    }
    yield delay(1.32, 'lamp-route');
    yield choose('wind');
    require(get().shutters.phase === 'armed', 'Cannot set the return');
    yield* go(-26, 4);
    yield* go(-16, 16);
    yield* go(-4, 22);
    yield* look(0, 22, -0.094);
    yield delay(1.12, 'courtyard');
    yield* go(0, 49);
    yield* go(26, 35);
  }
  function* cool(id: 'east' | 'passage') {
    const o = byDoor[id];
    yield* go(o.x + (o.side ? 1.46 : 0), o.z + (o.side ? 0 : 1.46));
    yield* look(o.x, o.z);
    yield* order('Ridoc');
    for (let i = 0; i < 70 && !get().leaves[id].released; i++) yield delay(0.12);
    require(get().leaves[id].released, 'Steam latch too hot');
  }
  function* watchMess() {
    const f = dossier.rumour;
    yield* go(f.x, f.z + 2.4);
    yield* look(f.x, f.z, -0.3);
    yield key('use');
    require(get().items.includes('rumour'), 'Could not hear the watch');
    yield delay(papers('rumour'), 'listen');
    yield key('plan');
    yield consider('watch-routes', false, true);
    yield choose('back');
    yield* members();
    yield choose('regroup');
    yield* cool('east');
  }
  function visible(g: Operation['guards'][number]) {
    const p = player();
    return Math.abs(angle(heading(p, g) - p.yaw)) < 0.8 &&
      visibleToPlayer(p, { x: g.x, z: g.z, y: g.y + 1.35 }, get().leaves, 31);
  }
  function* scan() {
    // Follow a sentry in sight until we have a sketch or the guard notices us.
    const p = player();
    const guard = get().guards.find(g => !get().recon.watched.includes(g.name) && visible(g));
    if (!guard) return;
    for (let i = 0; i < 36 && visible(guard) && !get().recon.watched.includes(guard.name); i++) {
      if (get().guards.some(g => g.suspicion > 0.2)) break;
      yield* look(guard.x, guard.z, Math.atan2(guard.y + 1.35 - head(p).y, distance(p, guard)));
    }
  }
  function* sealRelief() {
    yield* members();
    yield choose('regroup');
    yield key('plan');
    yield consider('command-levels');
    yield choose('leads');
    yield consider('assign-relief', true);
    yield choose('relief');
    yield consider('relief-form', true, true);
    // Recall the two eastern sentries on the way back to Battle Brief.
    for (const key of ['guards', 'word', 'word', 'bell', 'destination', 'destination']) yield choose(key);
    yield choose('delay', 'sealed-relief');
    require(get().recon.relief === 'ready', 'Relief rejected');
  }
  function* retrieveLedger() {
    const near = get().guards.find(g => distance(g, player()) < 6 && visible(g));
    if (near) {
      yield* look(near.x, near.z);
      yield* order('Imogen');
    } else {
      yield* look(51, -54, -0.08);
      yield* order('Quinn');
    }
    yield* go(36, -48);
    yield* read('convoy', true);
    if (near) {
      // Get behind the desk and send a projection back before the guard recovers.
      yield* go(29, -56, true);
      yield* look(45, -51);
      yield* order('Quinn');
    }
  }
  function* crossWings() {
    // Search the other two rooms on this floor before climbing the west spiral.
    yield* go(23, -59);
    yield* look(19, -59, -0.12);
    yield* together('Liam', 'Emery');
    yield* door('post');
    yield* go(12, -59);
    yield* look(0, -59, -0.04);
    yield* scan();
    yield* read('shift');
    yield* door('clerks');
    yield* go(-26, -57);
    yield* look(-42, -63);
    yield* order('Quinn');
    yield* go(-27, -49.8);
    yield* read('wax', true);
    yield* sealRelief();
    // Stay at the aisle mouth. Send Imogen into the patrol and retrieve across it.
    yield* go(-40.3, -55.6);
    yield* look(-48, -51);
    if (!get().graceUsed) yield* order('Imogen');
    yield* read('knots', true);
    yield* door('spiral');
    yield* go(-47, -84);
    if (get().graceUsed) {
      yield* look(-48, -99, 0.18);
      yield* order('Quinn');
    }
    yield* go(-38, -96.14);
    yield* scan();
    yield* door('aides');
    yield* read('stamp');
    if (recon === 'private') {
      // Bypass the gallery patrol. Cross the office to reach the signal tower.
      yield* go(-21.46, -116);
      yield* look(-20, -116);
      yield* order('Sawyer');
      for (let i = 0; i < 70 && !get().leaves.lobby.released; i++) yield delay(0.12);
      yield* door('lobby', -1);
      yield* door('private', -1);
      yield* door('cloak', -1);
      yield* door('passage', -1);
      return;
    }
    yield* door('aides', -1);
    yield* look(-4, -100);
    yield* scan();
    yield* go(0, -101);
    yield* go(38, -100);
  }
  function* compareReports() {
    yield key('plan');
    yield choose('notes');
    yield consider('review-notes', true);
    yield choose('evidence');
    yield consider('evidence', true, true);
    const pairs = [['bulletin', 'field'], ['convoy', 'sealed'], ['stamp', 'chimes']];
    for (const [i, pair] of pairs.entries()) {
      yield choose('finding/' + i);
      yield consider('finding-' + i);
      for (const file of pair) yield choose('source/' + file);
      // Both original documents are on the comparison page.
      yield delay(papers(pair[0]) + papers(pair[1]), 'pair-' + i);
      yield choose('connect');
      yield consider('deduce-' + i, true);
      yield choose('conclude/' + [1, 2, 0][i]);
      yield consider('finding-proved-' + i);
    }
    yield choose('back');
    yield choose('back');
    yield choose('back');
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
    if (recon) {
      yield consider('frame-proof', true, true);
      yield choose('mount');
      yield consider('fit-chart', true, true);
      const { rotation, offset: [x, y] } = get().recon;
      for (let i = 0; i < (4 - rotation) % 4; i++) yield choose('rotate');
      for (let i = 0; i < Math.abs(x); i++) yield choose(x > 0 ? 'left' : 'right');
      for (let i = 0; i < Math.abs(y); i++) yield choose(y > 0 ? 'up' : 'down');
      yield choose('fit', 'replacement');
      require(get().recon.fitted, 'Teaching copy does not fit');
    } else yield choose('proof/0');
    for (const [i, pin] of pins.entries()) {
      yield* go(7.01, pin.z);
      yield* look(pin.x, pin.z, 0.02);
      if (recon && !i) yield* order('Sawyer');
      else yield key('use');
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
    if (recon) yield consider('lectern', true);
    yield choose('submit/' + objective);
    for (let i = 0; i < 4; i++) {
      yield delay(study ? 6 : 1.5, 'speaker-' + i);
      yield choose('next');
    }
    yield delay(study ? 5 : 2.4, 'reveal');
    yield choose('offer');
    const answers = { map: [1, 0, 2], garrison: [1, 0], convoy: [2, 1], seal: [0], steel: [1] };
    for (const i of answers[objective]) {
      const frame = 'argument-' + i;
      yield recon ? consider(frame, true) : delay(study ? 4.6 : 1.1, frame);
      // Mistake the crest for proof of the date. Liam can cite the tower log.
      if (recon && get().challenge === 1) {
        yield choose('answer/1');
        yield consider('objection', true);
        yield choose('witness/call');
      } else yield choose('answer/' + i);
    }
    yield delay(study ? 8 : 2.5, 'decision');
    yield choose('conclude');
  }
  yield delay(study ? 25 : 1.5, 'table');
  yield key('use');
  for (let i = 0; i < 5 && get().plan.target !== objective; i++) yield choose('target');
  if (recon) yield* consultSquad();
  if (route === 'east' || route === 'steel') { yield choose('entry'); yield choose('entry'); }
  if (route === 'centre') yield choose('entry');
  const escape = options.exit && options.exit !== 'same' ? options.exit : route;
  if (route === 'centre' || escape === 'centre') yield choose('backup');
  if (escape === 'east') yield choose('exit');
  if (escape === 'west') { yield choose('exit'); yield choose('exit'); }
  yield choose('roster');
  // Take Ridoc along for a quiet, direct run. On the longer route the
  // pressure release draws the watch to the stair while we study the rooms.
  const freeze = route === 'east' && !recon && !study;
  if (route === 'centre' || freeze) {
    yield choose('role/Ridoc');
    yield choose('role/Ridoc');
    if (route === 'centre') yield choose('role/Heaton');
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
    if (recon) {
      yield* go(-15, 97);
      yield* read('bulletin');
      yield* read('teaching');
      yield* go(-36, 62);
    }
    if (recon && lamps) yield* lampPassage();
    else {
      yield* go(34, 64);
      yield* door('armoury');
    }
    yield* read('clasp');
    if (objective === 'steel') {
      yield* door('armoury', -1);
      return yield* present();
    }
    yield* read('decree');
    yield* read('watchlist');
    if (recon) yield* watchMess();
    else {
      yield* go(32, freeze ? -1.83 : -2.42);
      yield* look(32, -3.28, -0.5);
      if (freeze) yield* order('Ridoc');
      else yield key('use');
      if (options.watchValve) {
        for (let i = 0; i < 200 && !get().valve; i++) yield delay(0.05);
        require(get().valve?.frozen === freeze, 'Valve still hot');
        yield delay(0.38, freeze ? 'rime' : 'wheel');
        yield delay(0.62, freeze ? 'ice' : 'steam');
      }
    }
    if (options.observeCrossing) yield delay(options.observeCrossing);
    yield* door('east');
    if (recon) {
      yield* go(44, -30);
      yield* scan();
    }
    yield* go(44, -34);
    yield* door('dispatch');
    if (recon) yield* retrieveLedger();
    else yield* read('convoy');
    if (objective === 'convoy') {
      yield* door('dispatch', -1, true);
      yield* door('east', -1, true);
      yield* door('armoury', -1, true);
      return yield* present();
    }
    if (recon) yield* crossWings();
    else {
      yield* read('requisition');
      yield* door('servants');
      yield* go(40, -97);
    }
    if (recon !== 'private') yield* door('signal');
    yield* read('chimes');
    if (recon === true) yield* cool('passage');
    yield* door('passage');
    yield* door('cloak');
  } else {
    yield* go(3, 96);
    yield* go(0, 49);
    yield* members();
    yield choose('regroup');
    yield* go(4.25, 20);
    yield* go(0, -12);
    if (options.observeCrossing) yield delay(options.observeCrossing);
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
  if (recon) yield* read('familypost');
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
  if (recon) yield* compareReports();
  if (objective === 'map') yield* roll();
  yield key('light');
  if (options.observeGallery) yield delay(options.observeGallery);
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
