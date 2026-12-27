import type { PlayCue } from '../audio/types';
import type { Input, Setup } from '../contracts';
import { preparations } from './brief';
import { aim, target } from './focus';
import { dossier, prizes, type Submission } from './intelligence';
import { chart, collect, deliver, discuss, extract, followRoad, inspect } from './investigation';
import { exposure } from './lights';
import { assistWards, rotateWard } from './locks';
import { head, pointAlong, walk } from './motion';
import { coords, swingDoors, type Field } from './movement';
import { Navigator } from './navigation';
import { byDoor, chamber, spot } from './plan';
import { adviser, consult, research, studyWatch } from './recon';
import { argue, conclude, present, reveal, witness } from './presentation';
import { restoreLight, setShutters, shutters } from './shutters';
import { angle, distance, latch, limit, obstruction, openFloor, trace } from './space';
import { followSheet } from './staves';
import { burden, contingencies, coordinate, deploy, instruct, join, loose, mate, release, roles, routes, team,
  type Name, type Order } from './squad';
import { ask, caption, close, record, start, tip, type Operation } from './state';
import { encounter, enterRoom, introduce, whisper } from './story';
import { disturb, patrol } from './watch';

const next = <T>(options: readonly T[], val: T) => options[(options.indexOf(val) + 1) % options.length];

export class Mission {
  readonly s: Operation;
  readonly field: Field;
  constructor(setup: Setup, cue: PlayCue = () => {}, readonly checkpoint = () => {},
    private readonly firstPerson = () => true) {
    const old = setup.restored as Operation;
    const s = this.s = old?.schema === 1 && old.mode === setup.mode ? structuredClone(old) : start(setup);
    s.recon ??= preparations(s.seed);
    s.shutters ??= shutters();
    // Earlier saves could reopen the initial roster after the squad set out.
    if (s.plan.set && s.page === 'assign') ask(s, 'plan');
    // Older saves could open orders mid-roll and slow only the reaching arm.
    if (s.folding > 0) {
      if (s.page) ask(s, '');
      s.lift = s.folding;
    }
    this.field = {
      nav: new Navigator(s.leaves, s.navVersion), say: (by, line, duration, spoken) => caption(s, by, line, duration, spoken),
      noise: (at, n, why) => disturb(s, at, n, why),
      cue: (name, point, strength) => {
        if (!point) return cue(name, point, strength);
        const d = distance(point, s.player);
        if (d > 34 && name !== 'bell') return;
        const centre = { x: point.x, z: point.z, y: Math.max(point.y, spot(point.x, point.z).y + 0.93) };
        const blocked = d > 1.8 ? obstruction(head(s.player), centre, s.leaves) : 0;
        cue(name, point, strength, blocked);
      }
    };
    if (old) assistWards(s, this.field);
  }

  save() {
    return structuredClone({ ...this.s, navVersion: this.field.nav.version });
  }

  signal() {
    const { s } = this;
    s.command = aim(s);
    if (s.command.name) s.selected = s.command.name;
    if (s.command.door) {
      const o = byDoor[s.command.door];
      if (o.lock === 'heat') s.selected = 'Ridoc';
      else if (o.lock === 'ward') s.selected = 'Nadine';
      else s.selected = 'Sawyer';
    } else if (s.command.file === 'pump') s.selected = 'Ridoc';
    else if (s.command.file) s.selected = s.carrying || loose(s, s.command.file) ? 'Rhiannon' : 'Liam';
    else if (s.command.map || s.command.pin != null) s.selected = 'Rhiannon';
    else if (s.command.guard) s.selected = 'Imogen';
    ask(s, s.command.name ? 'orders' : 'members', s.command.name ? 'members' : '');
  }

  begin() {
    const { s, field } = this;
    s.intro = 30;
    s.stage = 'scout';
    deploy(s, field);
    ask(s, '');
    if (s.recon.suggested && s.plan.target === 'map') {
      caption(s, 'Imogen', 'Try the lecture hall first. Follow the leads on your plan, or go straight for the General’s map.');
    } else caption(s, 'Imogen', 'We’re going for ' + (s.plan.target === 'map' ? 'the General’s intelligence' : prizes[s.plan.target].title.toLowerCase()) +
      '. Take the ' + (s.plan.entry === 'West' ? 'stacks to the west.' : s.plan.entry === 'Centre' ? 'court to the grand stair.' : 'stores to the east.'));
    tip(s, '{plan}  Plan and notes     {signal}  Orders     {light}  Mage light', 10);
    this.checkpoint();
  }

  choose(key: string) {
    const { s, field } = this;
    if (!s.page || s.won != null) return;
    if (key === 'back') return close(s);
    if (key === 'resume' && s.stage !== 'present') return ask(s, '');
    if (s.page === 'witness' && key.startsWith('witness/')) return witness(s, key === 'witness/call', field);
    if (setShutters(s, key, field) || research(s, key, field)) return;
    if (key === 'roll' && s.page === 'replace') {
      ask(s, '');
      return chart(s, field, true);
    }
    if (key === 'map') return ask(s, 'map', s.page === 'plan' ? 'plan' : '');
    if (key === 'notes') return ask(s, 'notes', 'map');
    if (key === 'signal') return this.signal();
    if (key === 'plan' && !s.plan.set) return ask(s, 'plan');
    if (key === 'roster' && !s.plan.set) return ask(s, 'assign', 'plan');
    if (key === 'deploy' && !s.plan.set) return this.begin();
    if (key === 'entry') s.plan.entry = next(routes, s.plan.entry);
    if (key === 'exit') s.plan.exit = next(routes, s.plan.exit);
    if (key === 'backup') s.plan.backup = next(contingencies, s.plan.backup);
    if (key === 'target') s.plan.target = next(Object.keys(prizes) as Submission[], s.plan.target);
    if (key === 'regroup') {
      join(s, field);
      s.player.gesture = 0.94;
      s.orders++;
      field.cue('signal');
      return ask(s, '');
    }
    if (key === 'release') {
      release(s, field);
      return ask(s, '');
    }
    const [type, val] = key.split('/');
    if (type === 'wing' && s.page === 'map' && !s.plan.set) {
      const wing = routes.find(r => r === val);
      if (wing) { s.plan.entry = wing; field.cue('paper'); }
      return;
    }
    if ((type === 'select' || type === 'role' && !s.plan.set) && team.includes(val as Name)) {
      s.selected = val as Name;
      if (type === 'role') {
        const c = mate(s, s.selected);
        c.role = next(roles, c.role);
        c.nod = 1;
      } else ask(s, 'orders', 'members');
      return;
    }
    if (s.page === 'orders' && type === 'order') {
      if (instruct(s, field, s.selected, val as Order, s.command)) ask(s, '');
      return;
    }
    if (s.page === 'inspect') {
      if (key === 'text') {
        // Use the same default for the rest of this inspection, even after a camera change.
        s.readingFirst ??= this.firstPerson();
        s.text = !s.text;
      }
      if (key === 'zoom') s.zoom = s.zoom ? 0 : 1;
      if (key === 'spin') s.angle = angle(s.angle + 0.34);
    } else if (s.page === 'notes' && type === 'read' && s.items.includes(val)) {
      inspect(s, dossier[val], field, true);
    } else if (s.page === 'ward') rotateWard(s, key, field);
    else if (s.page === 'chart' && type === 'post') followRoad(s, Number(val), field);
    else if (s.page === 'proof' && type === 'proof') discuss(s, Number(val), field);
    else if (s.page === 'lectern' && type === 'submit') present(s, val as Submission, field);
    else if (s.page === 'show' && key === 'next') reveal(s, field);
    else if (s.page === 'offer' && key === 'offer') argue(s, 0, field);
    else if (s.page === 'case' && type === 'answer') argue(s, Number(val), field);
    else if (s.page === 'judgement' && key === 'conclude') conclude(s);
  }

  private throwCoin() {
    const { s, field } = this;
    if (s.coin > 0) return tip(s, 'Reach for another pebble in ' + Math.ceil(s.coin) + ' s', 2);
    const p = s.player, a = head(p);
    let last = coords(p);
    for (let i = 1; i < 60; i++) {
      const t = i / 60, b = pointAlong(p, 14 * t);
      b.y += t * (2.16 - t * 4.05);
      if (trace(a, b, s.leaves) < 0.993 || !chamber(b.x, b.z)) break;
      if (openFloor(b.x, b.z, s.leaves)) last = spot(b.x, b.z);
      if (b.y < last.y) break;
    }
    s.coin = 5.6;
    s.player.gesture = 0.93;
    field.cue('metal', last, 1.1);
    field.noise(last, 18.8, 'coin');
    tip(s, 'Stone cast · ' + Math.round(distance(p, last)) + ' m', 1.7);
  }

  private interact(input: Input) {
    const { s, field } = this;
    // Both cadets have their hands on the staves until the roll clears the wall.
    if (s.folding > 0) return;
    const keys = input.pressed;
    if (keys.has('back') && s.page) return close(s);
    if (keys.has('plan')) {
      if (s.page) return ask(s, '');
      if (!s.plan.set) {
        s.intro = 30;
        return ask(s, 'plan');
      }
      return ask(s, 'map');
    }
    if (keys.has('signal') && !s.plan.set && !s.page) {
      s.recon.origin = 'plan';
      return consult(s, adviser(s) ?? 'Imogen', field);
    }
    if (keys.has('signal') && s.plan.set) {
      if (s.page === 'orders' || s.page === 'members') return ask(s, '');
      if (s.page) return;
      return this.signal();
    }
    if (s.page) {
      if (s.page === 'inspect' && keys.has('focus')) this.choose('text');
      if (s.page === 'inspect' && keys.has('use')) close(s);
      return;
    }
    if (keys.has('light')) {
      s.player.flame = !s.player.flame;
      field.cue(s.player.flame ? 'flame' : 'wind', undefined, 0.62);
    }
    if (keys.has('throw') && s.plan.set) this.throwCoin();
    if (keys.has('use') || keys.has('peek') || keys.has('confirm')) {
      const action = target(s);
      if (action && (!keys.has('peek') || action.door)) return collect(s, action, field, keys.has('peek'));
      if (!s.plan.set) {
        s.intro = 30;
        ask(s, 'plan');
      } else tip(s, 'Face the latch or object and move closer', 1.92);
    }
    if (keys.has('skip') && !s.plan.set) {
      s.intro = 30;
      ask(s, 'plan');
    }
  }

  step(raw: number, input: Input, recenter = false) {
    const { s, field } = this;
    if (s.won != null) return;
    s.elapsed += raw;
    s.pageTurn += raw;
    s.line.age += raw;
    if (s.line.next && s.line.age >= s.line.hold) s.line = { ...s.line.next, age: 0 };
    s.tipTime = Math.max(0, s.tipTime - raw);
    if (s.stage === 'present') {
      s.show += raw;
      const p = s.player;
      p.breath += raw * 1.91;
      p.yaw = angle(p.yaw + input.lookX);
      p.pitch = limit(p.pitch + input.lookY, -1.28, 1.22);
      if (input.pressed.has('centre')) { p.yaw = Math.PI; p.pitch = 0; }
      if (s.page === 'show' && (s.show > 7.3 || input.pressed.has('skip'))) reveal(s, field);
      if (s.page === 'judgement' && s.show > 13) conclude(s);
      return;
    }
    // Reporting a prize beats the bell. Choosing what to present still
    // counts toward elapsed play time. Walking away restarts the deadline.
    if (s.page === 'lectern') {
      s.player.breath += raw * 1.91;
      this.interact(input);
      return;
    }
    const slow = s.page === 'members' || s.page === 'orders' ? 0.21 : 1;
    const dt = raw * slow;
    s.time += dt;
    restoreLight(s, field);
    if (s.time >= s.limit) {
      s.won = false;
      s.end = 'The third bell';
      s.reason = 'The three hours ran out before you reported to Battle Brief. Take a shorter route or bring back an earlier find.';
      return;
    }
    if (s.intro < 30) introduce(s, raw);
    const p = s.player;
    this.interact(input);
    s.coin = Math.max(0, s.coin - dt);
    s.alarm = Math.max(0, s.alarm - dt);
    if (s.page === 'inspect') {
      s.angle = angle(s.angle + input.lookX + input.x * raw * 1.64);
      s.tilt = limit(s.tilt + input.lookY + input.y * raw * 1.4, -1.16, 1.14);
      if (input.pressed.has('centre')) s.angle = s.tilt = 0;
    }
    const read = s.page === 'inspect' || s.page === 'map';
    const hands = s.folding > 0 || !!s.page;
    const sheet = s.page === 'map' || s.page === 'inspect' || s.page === 'chart';
    if (read) {
      p.pitch += (-0.152 - p.pitch) * (1 - Math.exp(-raw * 9));
    }
    const movement = hands ? { ...input, x: 0, y: 0, lookX: 0, lookY: 0 } : input;
    const load = burden(s);
    walk(p, s.leaves, movement, dt, load, recenter && !hands, (surface, radius) => {
      const muffled = s.wind > 0 ? 0.31 : 1;
      field.cue(surface, undefined, limit(0.22 + radius / 14, 0.28, 1.42) * muffled);
      if (p.speed > 1.4) field.cue('leather', undefined, p.crouching ? 0.19 : 0.57);
      field.noise(p, radius * muffled, 'steps');
    }, hands);
    if (s.folding > 0) followSheet(s, dt);
    s.pathLength += dt * p.speed;
    if (s.stage === 'planning' && (p.z < 92.4 || Math.abs(p.x) > 14.7)) this.begin();
    if (s.lift > 0) {
      s.lift -= dt;
      if (s.lift <= 0) s.reach = undefined;
      else if (s.lastDoor && !sheet) s.reach = latch(byDoor[s.lastDoor], s.leaves[s.lastDoor].open);
    }
    if (s.folding > 0) {
      s.folding = Math.max(0, s.folding - dt);
      if (s.folding === 0) {
        extract(s, field);
        this.checkpoint();
      }
    }
    if (s.drawerOpen !== (s.drawer > 0.999) || !s.drawerOpen && s.drawer > 0) {
      s.drawer = limit(s.drawer + dt * (s.drawerOpen ? 1.53 : -1.53));
    }
    if (swingDoors(dt, s.leaves, [p, ...s.mates, ...s.guards])) field.nav.refresh();
    if (!s.plan.set) return;
    const r = chamber(p.x, p.z)!;
    enterRoom(s, r, this.checkpoint);
    s.aiTime += dt;
    if (s.aiTime >= 0.05 - 1e-8) {
      const tick = 0.05;
      s.aiTime -= tick;
      s.exposed = exposure(p, s.extinguished);
      studyWatch(s, tick, field);
      const casts = s.casts;
      coordinate(s, tick, field);
      if (s.casts !== casts) assistWards(s, field);
      patrol(s, tick, field);
      encounter(s, field);
      whisper(s, field);
      if (s.pending && !s.page && !s.folding) {
        const file = dossier[s.pending];
        s.pending = '';
        if (file && !s.items.includes(file.id)) deliver(s, file, field);
      }
    }
    for (const [at, message] of [[2 / 3, 'One hour left.'], [5 / 6, 'Thirty minutes. Head for Battle Brief.'],
      [17 / 18, 'Ten minutes! Bring what we have.']] as const) {
      if (s.time >= s.limit * at && s.time - dt < s.limit * at) {
        caption(s, 'Imogen', message);
        field.cue('bell');
      }
    }
  }
}
