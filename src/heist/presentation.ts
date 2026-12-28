import type { Outcome } from '../contracts';
import { questions as findings } from './brief';
import { prizes, type Submission } from './intelligence';
import { compared } from './investigation';
import { entrant } from './motion';
import type { Field } from './movement';
import { ask, type Operation } from './state';

export const offers = [
  ['Third Squad · First Wing', 'Flight buckles', 'They know how our buckles fail. A hooked blade here and a rider loses a stirrup.'],
  ['First Squad · Second Wing', 'A rider’s jacket', 'An enemy wearing this could pass for one of our cadets at a distance. The lining even carries the wing colours.'],
  ['Third Squad · Fourth Wing', 'Sealed flight orders', 'Tomorrow’s patrol times. We could name every hour when the southern approach is clear.'],
  ['First Squad · Third Wing', 'A dragon’s defences', 'We found a study of the joints under the wing. An archer could find the gaps in the scales.']
] as const;

type Question = [string, [string, string, string], number];
export const questions: Record<Submission, Question[]> = {
  map: [
    ['Where would you strike?', ['Rook, to draw out the largest force', 'Glass Ford, to cut the supply road', 'Briar, to drive the watch east'], 1],
    ['What makes the information current?', ['Red ink marks last night’s fighting', 'The crest on the frame', 'A courier copied the chart a year ago'], 0],
    ['And if the ford is lost?', ['We gain an escort from the quarry', 'White Gate can be supplied by boat', 'The road to Northcut is severed'], 2]
  ],
  garrison: [
    ['How many can still defend the crossing?', ['Eighteen', 'Twelve', 'Eighty'], 1],
    ['How do you know the public brief is wrong?', ['The sealed return accounts for sixty-eight transfers', 'The sentry changed early', 'The convoy was delayed'], 0]
  ],
  convoy: [
    ['Which stretch has no escort?', ['Merrow to the quarry', 'Red Fell to Rook', 'The ford to Northcut'], 2],
    ['What does the enemy gain?', ['A route through every post', 'The chance to intercept six grain wagons', 'The location of a flight field'], 1]
  ],
  seal: [['What could an enemy do with it?', ['Forge a pass', 'Undo a ward', 'Command a dragon'], 0]],
  steel: [['Where is the weak point?', ['The rivets', 'The inner release', 'The saddle tree'], 1]]
};

export function present(s: Operation, selection: Submission, field: Field) {
  if (!s.prizes.includes(selection) || s.time >= s.limit) return false;
  s.recon.disputed = -1;
  s.returned = s.time;
  s.elapsedReturn = s.elapsed;
  s.selection = selection;
  s.stage = 'present';
  s.part = s.show = s.answers = s.challenge = 0;
  s.player = entrant(34, 75.54);
  s.player.yaw = Math.PI;
  s.player.pitch = 0.012;
  s.reach = undefined;
  s.lift = 0;
  s.carrying = selection === 'map';
  s.tipTime = s.line.hold = 0;
  ask(s, 'show');
  field.cue('crowd', undefined, 0.64);
  return true;
}

export function reveal(s: Operation, field: Field) {
  if (s.page !== 'show') return;
  if (s.part < 4) {
    s.part++;
    s.show = 0;
    field.cue(s.part === 4 ? 'gasp' : 'crowd', undefined, 0.64);
    if (s.part === 4) ask(s, 'offer');
  }
}

export function argue(s: Operation, choice: number, field: Field) {
  if (s.page === 'offer') {
    s.show = 0;
    ask(s, 'case');
    field.cue(s.selection === 'map' ? 'map' : 'stamp');
    return;
  }
  if (s.page !== 'case') return;
  const list = questions[s.selection];
  const correct = choice === list[s.challenge][2];
  const fact = s.selection === 'map' ? [0, 2, 1][s.challenge] : s.selection === 'garrison' ? 0 : -1;
  if (!correct && s.recon.proven.includes(fact) && !s.recon.witnesses.includes(fact)) {
    s.recon.disputed = fact;
    ask(s, 'witness');
    field.cue('murmur');
    return;
  }
  if (correct) s.answers++;
  nextQuestion(s, field);
}

export function witness(s: Operation, support: boolean, field: Field) {
  const fact = s.recon.disputed;
  if (s.page !== 'witness' || !s.recon.proven.includes(fact) || s.recon.witnesses.includes(fact)) return;
  s.recon.appeals ??= [];
  s.recon.appeals.push({ fact, began: s.elapsed - s.pageTurn, answered: s.elapsed });
  if (support) {
    s.answers++;
    s.recon.witnesses.push(fact);
    field.cue('paper');
    s.recon.comment = findings[fact].result;
  }
  s.recon.disputed = -1;
  nextQuestion(s, field);
}

function nextQuestion(s: Operation, field: Field) {
  const list = questions[s.selection];
  s.challenge++;
  if (s.challenge < list.length) return ask(s, 'case');
  const precise = s.answers === list.length;
  const corroborated = compared(s);
  const value = prizes[s.selection].value;
  s.score = Math.max(0, value - (list.length - s.answers) * 12 + (corroborated && s.selection === 'garrison' ? 6 : 0));
  const win = precise && (s.selection === 'map' || s.selection === 'garrison' && corroborated && s.mode !== 'challenge');
  s.verdict = win ? 60 : 0;
  s.part = 5;
  s.mood = win ? 1 : 2;
  s.show = 0;
  s.reason = win ? s.selection === 'map' ?
    'You showed us exactly where our northern line could fail. Positions, numbers, roads, even last night’s attacks. Sixty points to Second Squad.' :
    'Two signed accounts. Sixty-eight missing defenders. You have exposed a hole in our line. Sixty points to Second Squad.' :
    !precise ? 'Your find deserves attention. Your argument does not match the evidence. First Squad of Third Wing takes the points.' :
      'A useful find, but a study of a dragon’s defences could change more than one engagement. First Squad of Third Wing wins the sixty.';
  field.cue(win ? 'cheer' : 'murmur');
  ask(s, 'judgement');
}

export function conclude(s: Operation) {
  s.won = s.verdict === 60;
  s.end = s.won ? 'The strongest intelligence' : 'The judges have decided';
}

export function outcome(s: Operation): Outcome {
  return {
    won: !!s.won, title: s.end, seconds: s.elapsed,
    description: s.reason,
    stats: [
      ['Submission', s.returned && s.prizes.length ? prizes[s.selection].title : 'None'],
      ['Intelligence value', s.score + ' / 60'],
      ['Award', s.verdict + ' points'],
      ['Spotted', String(s.detections)], ['Orders', String(s.orders)],
      ['Signets & support', s.actions.length + ' / 9'], ['Simultaneous orders', String(s.coordinated)],
      ['Discoveries', String(s.read.length)], ['Patrols studied', String(s.recon.watched.length)],
      ['Conclusions proved', s.recon.proven.length + ' / 3'],
      ['Relief order', s.recon.relief === 'sent' ? s.recon.taken.length + ' moved' :
        s.recon.relief === 'failed' ? 'Challenged' : 'Unused'],
      ['Patrol lamps', s.shutters.phase === 'dark' || s.shutters.phase === 'spent' ?
        s.shutters.rows.filter(i => i >= 0).length + ' / 3 levels' : 'Unused'],
      ['Teaching copy', s.recon.swapped ? 'In the frame' : 'Unused'],
      ['Route', (s.crossed || 'Lower floor') + (s.routeBack ? ' / ' + s.routeBack : '')],
      ['Distance', Math.round(s.pathLength) + ' m']
    ]
  };
}
