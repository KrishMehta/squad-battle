import { returning } from './directions';
import { dossier } from './intelligence';
import { head, type Player } from './motion';
import { coords, type Field } from './movement';
import { patrolVoice } from './overheard';
import { chamber, spot, type Chamber } from './plan';
import { afterSpeech, caption, close, record, tip, type Operation } from './state';
import { mate, ready, sight } from './squad';
import { distance } from './space';
import { checkPass, distract, forget, occupied } from './watch';

export const opening = [
  [0, 'Commandant Panchek', 'Squad leaders, executive officers, section leaders and wingleaders, step outside. Your part is over.'],
  [5.41, 'Commandant Panchek', 'Bring us the one thing that would most help Navarre’s enemies. Three hours. Battle Brief. Sixty points.'],
  [11.2, 'Imogen', 'I have command. Think like the enemy. What could hurt us most?'],
  [15.2, 'Liam', 'Information. We don’t need a weapon if we know where to use one.'],
  [19.46, 'Violet', 'The General’s office. She keeps her field reports there. Let’s see the plan.']
] as const;
export function introduce(s: Operation, dt: number) {
  for (const [i, [at, by, line]] of opening.entries()) {
    if (s.intro <= at && s.intro + dt > at) caption(s, by, line, (opening[i + 1]?.[0] ?? 26) - at);
  }
  s.intro += dt;
}

const details: Record<string, [string, string]> = {
  academic: ['Imogen', 'Stacks to the west. Stores to the east. We must be back in this hall before the third bell.'],
  library: ['Violet', 'The keepers record keys as carefully as books. I’ll check their desk.'],
  lamps: ['Rhiannon', 'I can draw the key from the desk. It fits the brass board in the far corner. We could put out the patrol lamps.'],
  armoury: ['Sawyer', 'The stores will have something we can use. I’d check the cabinet and the table.'],
  watch: ['Ridoc', 'The latch is too hot to touch. Point it out to me or find the valve at the west table.'],
  court: ['Liam', 'The stairs to the north lead up to the watch. I can scout from the landing.'],
  walk: ['Imogen', 'Stay off the bright stones. Look for a way through the offices.'],
  records: ['Nadine', 'There should be a warden’s handbook here. Try the low cabinet on the west side.'],
  dispatch: ['Rhiannon', 'The couriers keep the stair key at the back. Is that a convoy ledger on the front desk?'],
  guard: ['Sawyer', 'The carpet will cover our steps. Use the screens if the patrol turns around.'],
  spiral: ['Imogen', 'Single file around the drum. Take the left-hand curve.'],
  gallery: ['Liam', 'The captain has the run of this gallery. A projection could get him clear of the door.'],
  aides: ['Violet', 'My mother takes her visitors through the waiting room. The door is on our right.'],
  signal: ['Ridoc', 'That hot brass latch on the left leads to the General’s robing room.'],
  office: ['Violet', 'Her desk and the western cabinet. Those papers will tell us what to look for on the wall.']
};
export function enterRoom(s: Operation, r: Chamber, checkpoint: () => void) {
  if (s.stage === 'present' || !s.plan.set) return;
  if (!s.crossed && r.room === 'stairs') s.crossed = r.name;
  if (returning(s) && r.room === 'stairs' && r.base === 0 && s.player.vz > 0) s.routeBack = r.name;
  if (s.insights.includes(r.id)) return;
  record(s.insights, r.id);
  if (!s.carrying && r.id === 'office') {
    s.stage = 'study';
    s.safeTime = s.time;
    checkpoint();
  } else if (!s.carrying && s.stage === 'scout' && r.zone !== 'public') {
    s.stage = 'infiltration';
    checkpoint();
  }
  if (!s.carrying && details[r.id] && (s.line.age >= 1.5 || s.line.spoken)) afterSpeech(s, ...details[r.id], 5);
}

export function encounter(s: Operation, field: Field) {
  const p = s.player;
  const occupied = s.page && !['members', 'orders'].includes(s.page);
  if (s.stage === 'study' && s.time - s.safeTime > 61 && !s.whispers.includes('watch')) {
    record(s.whispers, 'watch');
    const captain = s.guards.find(g => g.name === 'Captain');
    if (captain && captain.mode === 'patrol') {
      distract(captain, spot(0.5, -105.42), 'inspection', 1.5, 43);
      caption(s, 'Liam', 'The captain is checking the doors. Keep clear of the light.');
    }
  }
  if (s.detections && s.marked > 4.77 && occupied) {
    const reading = s.page === 'inspect';
    s.returnPage = '';
    close(s);
    s.page = '';
    tip(s, reading ? 'Get to cover · Reopen the report in {plan} Evidence' :
      'Break sight · Sprint to cover or signal Imogen', 3.8);
  }
  if (!s.captured) return;
  s.captured = false;
  const guards = s.guards.filter(g => g.pursuing && distance(p, g) < 5.2);
  const guard = guards.sort((a, b) => b.contact - a.contact)[0];
  if (!guard) return;
  const pass = !s.whispers.includes('pass') && !s.carrying && s.items.includes('decree') && p.y < 11.6;
  const contingency = s.plan.backup;
  const c = mate(s, contingency === 'Cover' ? 'Imogen' : contingency === 'Scatter' ? 'Quinn' : 'Emery');
  const help = !s.graceUsed && ready(c) && distance(c, p) < (c.name === 'Quinn' ? 28 : 8) &&
    (sight(c, head(p), s) || c.name === 'Quinn');
  if (pass || help || s.mode === 'practice' || s.difficulty === 'guided' && !s.graceUsed) {
    if (pass) {
      caption(s, 'Violet', 'Kestrel. The officer of the day sent me. Here’s the seal.');
      record(s.whispers, 'pass');
      s.passAt = s.time;
      field.cue('paper');
    } else if (help) {
      c.reserve = 0;
      c.tired = 20;
      c.gesture = 1;
      s.casts++;
      record(s.actions, c.name);
      s.graceUsed = true;
      if (contingency === 'Scatter') {
        const copy = spot(p.x, p.z);
        s.decoy = { ...copy, life: 8, guard: guard.name };
        field.cue('projection', copy);
        caption(s, c.name, 'Let him chase me. Go!');
      } else if (contingency === 'Wind') {
        s.wind = 22;
        field.cue('wind', p);
        caption(s, c.name, 'I can give you cover. Get away from him.');
      } else {
        field.cue('memory', guard);
        caption(s, c.name, 'He’s forgotten your face. Make sure he doesn’t see it again.');
      }
    } else {
      s.graceUsed = true;
      caption(s, 'Imogen', s.mode === 'practice' ? 'You were caught. Practise getting out of sight if they come back.' : 'I’ll take this one. Run!');
    }
    for (const g of guards) {
      if (pass) checkPass(g);
      else if (contingency === 'Cover' || !help) forget(g, 9);
      else {
        g.visible = g.pursuing = false;
        g.response = 0;
        distract(g, coords(s.player), contingency === 'Wind' ? 'wind' : 'projection', 3.33, 9);
      }
    }
    s.immunity = pass ? 13 : 6;
    s.marked = 0;
    s.knocks++;
    s.page = '';
  } else {
    s.won = false;
    s.end = 'Taken by the watch';
    const advice = p.flame ? 'Put out the blue flame before you cross a sightline. Even a dark corridor offers little cover while you carry a light.' :
      s.carrying && s.assist <= 0 ? 'Ask Rhiannon to take some of the weight of the roll. You’ll move faster on the way out.' :
      s.graceUsed ? 'The squad had already covered one close call. Break sight behind a screen before the watch closes in again.' :
      !ready(c) ? c.name + ' was still recovering. Keep a signet in reserve for the next crossing.' :
      'Keep ' + c.name + ' close enough to intervene. Put a lookout at the next turn.';
    s.reason = (guard.name === 'Captain' ? 'The captain' : guard.name) + ' caught you. ' + advice;
  }
}

const reports: Record<string, string> = {
  Bel: 'Mind the west stair. You can’t see the turn from here.',
  Orr: 'I want the whole flight clear when the officers come down.',
  Dale: 'If that bell rings again, send someone down to Dispatch.',
  Nell: 'Have the scribes left the seal out again?',
  Ward: 'Straight up to Command. No stopping on the stair.',
  Venn: 'There’s a runner due from the tower. Listen for the bell.',
  Enna: 'One more round past the aides. Then I’m off.',
  Captain: 'The General took the field return. Keep an eye on the door.',
  Kerr: 'I’ll take the far end of the gallery.',
  Hale: 'No lamps by the shutters. They’ll read it as a signal.',
  Cairn: 'Someone tell the aides to keep their voices down.'
};

export function whisper(s: Operation, field: Field) {
  // A sudden break in the watch's chatter gives a listener a final
  // chance to retreat before the alarm. A lost sightline stays quiet.
  if (s.line.age < s.line.hold) {
    if (s.line.by.startsWith('Watch · ')) {
      const speaker = s.guards.find(g => 'Watch · ' + g.name === s.line.by);
      if (speaker && (occupied(speaker) || speaker.visible && speaker.suspicion >= 0.76)) {
        s.line.hold = s.line.age;
      }
    }
    return;
  }
  if (s.page || s.stage === 'present') return;
  const p = s.player;
  if (distance(p, dossier.rumour) < 14 && !s.whispers.includes('mess') && chamber(p.x, p.z)?.id === 'watch') {
    record(s.whispers, 'mess');
    caption(s, 'Off-duty guards', '“Who was that down by the landing?” “Another cadet looking for a way up?”', 5.4, 'landing');
    return;
  }
  if (s.time < s.reminder) return;
  s.reminder = s.time + 6;
  const g = s.guards.find(g => distance(g, p) < 10 && Math.abs(g.y - p.y) < 3.6 &&
    !occupied(g) && g.mode !== 'chase' && !(g.visible && g.suspicion >= 0.76) && !s.whispers.includes(g.name));
  if (g) {
    const searching = g.mode === 'search' || g.mode === 'listen';
    const line = searching ? 'I heard it too. Check the other side.' : reports[g.name] ?? 'Keep this way clear.';
    const spoken = patrolVoice(g.name, searching ? 'search' : 'report');
    caption(s, 'Watch · ' + g.name, line, spoken ? 4.6 : 3.2, spoken);
    if (!spoken) field.cue('murmur', g, 0.7);
    record(s.whispers, g.name);
  }
}
