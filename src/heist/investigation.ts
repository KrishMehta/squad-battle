import { sheetReady, trackChart } from './brief';
import { regroupHint, rollReach, type Target } from './focus';
import { dossier, pins, prizes, steamVent, warMap, type File, type Submission } from './intelligence';
import { turnDoor } from './locks';
import { coords, type Field } from './movement';
import { spot } from './plan';
import { dispatchRelief } from './recon';
import { darken, openBox } from './shutters';
import { bearer, instruct } from './squad';
import { distance } from './space';
import { rollTime } from './staves';
import { afterSpeech, ask, caption, record, tip, type Operation } from './state';
import { distract, occupied } from './watch';

export const lineOfSupply = [8, 7, 6];
export const fieldTasks = [
  'Find the depot with forty-eight infantry on the red supply line. Start your trace there.',
  'Follow its red road to the crossing where last night’s fighting is marked.',
  'Which post with eighteen soldiers depends on that road?',
  'The same crossing feeds two garrisons. Check the official brief against the field return.'
];

export function retain(s: Operation, prize: Submission) {
  if (!s.prizes.includes(prize)) s.prizes.push(prize);
  s.prizes.sort((a, b) => prizes[b].value - prizes[a].value);
  s.selection = s.prizes[0];
}

function keepEvidence(s: Operation, f: File) {
  record(s.read, f.id);
  record(s.items, f.id);
  if (f.submit) retain(s, f.submit);
}

export function deliver(s: Operation, f: File, field: Field) {
  if (!s.guards.some(g => g.pursuing)) return inspect(s, f, field);
  // A late retrieval must not take the controls away during a pursuit.
  keepEvidence(s, f);
  if (s.line.by === 'Rhiannon') caption(s, 'Rhiannon', 'I have it. Keep moving!');
  tip(s, f.name + ' saved · {plan}  Evidence', 6);
}

export function inspect(s: Operation, f: File, field: Field, fromNotes = false) {
  keepEvidence(s, f);
  s.file = f.id;
  s.reach = undefined;
  s.lift = 0;
  s.note = '';
  ask(s, 'inspect', fromNotes ? 'notes' : '');
  field.cue(f.kind === 'object' ? 'metal' : 'paper');
  if (!fromNotes && f.effect) caption(s, 'Violet', f.effect, 5);
}

function handle(s: Operation, f: File, field: Field) {
  const p = s.player;
  switch (f.kind) {
    case 'decoy': {
      record(s.items, f.id);
      field.cue('bell', f);
      field.noise(f, f.id === 'bell' ? 92 : 78, 'bell');
      const name = f.id === 'bell' ? 'Captain' : 'Orr';
      const guard = s.guards.find(g => g.name === name);
      if (guard) {
        distract(guard, f.id === 'bell' ? spot(40, -54) : spot(0, 8), 'bell', 4, 48);
      }
      caption(s, 'Violet', 'That should bring the watch. We need to move.');
      break;
    }
    case 'mechanism': {
      if (f.id === 'shutters') return openBox(s, field);
      if (f.id === 'drawer') {
        s.drawerOpen = !s.drawerOpen;
        field.cue('drawer', f);
        field.noise(f, 5, 'drawer');
        if (s.drawerOpen) tip(s, 'A field return · Look down into the drawer');
      } else {
        record(s.items, f.id);
        s.valve = { at: s.time, frozen: false };
        field.cue('steam', f);
        field.noise(f, 48, 'steam');
        // The pressure line vents in the stair landing, beyond the closed door.
        field.noise(steamVent, 31, 'steam');
        caption(s, 'Violet', f.effect!);
      }
      break;
    }
    case 'tip': {
      record(s.items, f.id);
      record(s.read, f.id);
      record(s.whispers, 'mess');
      afterSpeech(s, f.author, f.text, 10.5, 'relief');
      if (s.line.next?.spoken === 'relief') tip(s, 'Listening · The conversation is in Evidence', 2.1);
      break;
    }
    case 'paper': case 'object': {
      if (s.carrying && p.speed > 3) return tip(s, 'Stop to take out the papers.');
      inspect(s, f, field);
    }
  }
}

export function chart(s: Operation, field: Field, leaveBare = false) {
  const p = s.player;
  if (s.engaged.length < 2 || s.trace.length < 3) {
    s.note = '';
    field.cue('map');
    ask(s, s.trace.length === 3 ? 'proof' : 'chart');
    return;
  }
  if (distance(p, warMap) > rollReach) return tip(s, 'Move closer to the centre of the chart to roll it up.');
  // The last piece of the replacement may turn up after both pins are free.
  if (!leaveBare && sheetReady(s) && !s.recon.fitted) return ask(s, 'replace');
  const helper = bearer(s);
  if (!helper) {
    caption(s, 'Violet', 'Too heavy. I need another pair of hands at the wall.');
    tip(s, regroupHint);
    return;
  }
  s.support = helper.name;
  s.folding = rollTime;
  s.reach = warMap;
  s.lift = s.folding;
  helper.order = 'brace';
  helper.aim = { point: spot(7.29, p.z > warMap.z ? -117.81 : -115.75) };
  helper.gesture = rollTime;
  field.cue('map');
  caption(s, helper.name, 'I’ve got this end. Roll it toward you.');
}

export function extract(s: Operation, field: Field) {
  s.carrying = true;
  s.player.crouching = false;
  s.carryAt = s.time;
  s.stage = 'escape';
  s.recon.swapped = s.recon.fitted;
  if (!s.recon.swapped) s.alarm = 23;
  retain(s, 'map');
  const helper = s.mates.find(c => c.name === s.support);
  if (helper) instruct(s, field, helper.name, 'follow', { point: coords(s.player) }, true);
  const captain = s.guards.find(g => g.name === 'Captain');
  if (!s.recon.swapped && captain && !occupied(captain) && captain.reason !== 'projection') {
    distract(captain, spot(0, -118), 'map', 4.8, 52);
  }
  for (const g of s.guards) {
    if (s.recon.swapped || g.name === 'Captain' || g.mode !== 'patrol') continue;
    if (g.memory.length || s.difficulty === 'expert') {
      g.direction *= -1;
      g.recently = 50;
      g.keep = 0;
    }
  }
  field.cue('strain');
  field.noise(warMap, s.recon.swapped ? 4.6 : 11.6, 'paper');
  caption(s, 'Imogen', s.recon.swapped ? 'The copy is in place. Leave before anyone takes a closer look.' :
    'Down to Battle Brief. Watch the main door. The captain may have a key.');
  if (s.shutters.trigger === 'chart') darken(s, field);
  dispatchRelief(s, field);
  tip(s, '{signal}  Use wind or retrieval to help bear the weight', 7);
}

export function followRoad(s: Operation, i: number, field: Field) {
  if (s.trace.length === 3) return;
  s.reach = warMap;
  s.lift = 1.13;
  if (i !== lineOfSupply[s.trace.length]) {
    s.note = ['Look for the number 48 southwest of the crossing.', 'Find the red crosses on the river.', 'Follow the road northeast to the number 18.'][s.trace.length];
    field.cue('back');
    return;
  }
  s.trace.push(i);
  field.cue('paper');
  s.note = '';
  if (s.trace.length === 3) {
    caption(s, 'Violet', 'A thin line of twelve soldiers protects both roads. Anyone who knew could cut them in a night.');
    ask(s, 'proof');
  }
}

export function collect(s: Operation, action: Target, field: Field, partial = false) {
  if (action.approach) return tip(s, action.label);
  s.reach = coords(action.point);
  s.lastDoor = '';
  s.lift = 0.91;
  s.tipTime = 0;
  switch (action.kind) {
    case 'file': return handle(s, dossier[action.id], field);
    case 'table':
      s.intro = 30;
      field.cue('map');
      return ask(s, 'plan');
    case 'door': return turnDoor(s, action.id, field, partial);
    case 'chart': return chart(s, field);
    case 'pin': {
      if (s.trace.length < 3) return tip(s, 'Study the chart from the centre first. Identify the weak road.');
      if (!s.engaged.includes(action.pin!)) {
        s.engaged.push(action.pin!);
        field.cue('metal', pins[action.pin!]);
        field.noise(pins[action.pin!], 4.7, 'brass');
      }
      return tip(s, s.engaged.length > 1 ? 'Both pins lifted · Return to the centre to roll up the chart' :
        'One pin left · Rhiannon can draw it out with retrieval');
    }
    case 'podium':
      if (!s.prizes.length) return tip(s, 'Bring leadership something an enemy could use. Check the stores east of the court.');
      return ask(s, 'lectern');
  }
}

export const compared = (s: Operation) => s.items.includes('field') && (s.items.includes('official') || s.items.includes('bulletin'));

export function discuss(s: Operation, choice: number, field: Field) {
  trackChart(s, choice);
  field.cue('stamp');
  ask(s, '');
  if (choice === 0 && !compared(s)) {
    const needPublic = !s.items.includes('official') && !s.items.includes('bulletin');
    caption(s, 'Violet', 'I want something in writing to back up those numbers.');
    tip(s, needPublic ? 'Check the public return on the desk.' : 'Look for the field return in the west cabinet.', 8);
    return;
  }
  caption(s, 'Violet', choice === 0 ? 'Eighty listed. Twelve actually on duty. That changes every order on the frontier.' :
    'The chart itself will show more than any single report.');
  if (s.plan.target === 'garrison') return tip(s, 'Bring the two returns to Battle Brief, or lift the brass pins to take the chart.', 8);
  tip(s, s.engaged.length ? 'Lift the last pin, then bring a cadet to the chart.' :
    'Lift the brass pins at both edges of the map. Ask a squad member to help.', 8);
}
