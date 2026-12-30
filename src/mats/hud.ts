import type { Hud, Meter, Outcome, Preferences } from '../contracts';
import { presets } from '../rider/pose';
import { moves, threatening } from './combat';
import { bouts, canFinish, clamp, counterTime, radius, range, riderFor, type Match } from './match';

function clock(time: number) {
  const t = Math.max(0, Math.ceil(time));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}

function firstName(s: Match) {
  return presets[riderFor(s)].name.split(' ')[0];
}

function grip(s: Match) {
  const attack = s.hold.attacker === 0;
  const right = attack ? s.hold.turn > 0 : s.hold.turn < 0;
  const direction = right ? 'right' : 'left';
  if (s.phase === 'tie') return attack ?
    'Hold {grapple} and drive forward ' + direction :
    'Hold {guard} and pull back ' + direction;
  if (s.bout < 2) return 'Takedown';
  return attack ? 'Hold {grapple} and pull back to lock' :
    'Hold {guard} and slip back ' + direction;
}

function advice(s: Match, help: boolean) {
  const [p, a] = s.players;
  if (s.phase === 'tie' || s.phase === 'throw' || s.phase === 'pin') return grip(s);
  if (s.phase === 'rise') return (s.leader === 0 ? firstName(s) : bouts[s.bout].wing) + '  ·  ' + s.finish;
  if (help && p.counter > 0 && !p.move && p.stunned <= 0 && p.stamina >= moves.strike.cost) {
    return p.stamina >= moves.heavy.cost ? 'Counter  ·  {strike} Quick  ·  {heavy} Heavy' : 'Counter  ·  {strike} Quick';
  }
  if (s.duration > 0) return s.message;
  if (!help) return '';
  if (p.stamina < 21) return 'Release guard and breathe';
  if (a.move === 'grapple' && !a.contact) return 'Step back and hold {guard}';
  if (radius(p) > 3.63) return 'Near the chalk  ·  Circle inward';
  if (a.stamina < 24 || a.balance < 38) return 'Close in  ·  Hold {grapple} to throw';
  if (s.mind.repeats >= 2) return 'Change your rhythm. They know that move.';
  if (s.clock < 5) return range(p, a) > 1.6 ? '{move} Close the gap' : '{strike} Quick  ·  {heavy} Heavy';
  if (s.clock < 11) return p.move ? '' : 'Tap {guard} just before impact';
  if (s.clock < 19) return '{evade} Slip sideways, then strike';
  if (s.clock < 27) return 'Drop their balance before you grapple';
  if (s.level === 0 && !a.contact) {
    if (a.move === 'heavy') return '{evade} Slip sideways';
    if (a.move === 'strike') return '{guard} Guard';
  }
  return '';
}

function simpleAdvice(s: Match, help: boolean): Pick<Hud, 'prompt' | 'timing'> {
  const [p, a] = s.players;
  if (s.phase === 'rise') return { prompt: advice(s, false) };
  if (s.phase === 'tie' || s.phase === 'pin' || s.phase === 'throw') {
    if (s.phase === 'throw' && s.bout < 2) return { prompt: 'Takedown' };
    const attack = s.hold.attacker === 0;
    const finish = s.phase === 'tie' ? 'throw' : 'lock';
    return {
      prompt: attack ? 'Hold {strike} to ' + finish : 'Hold {guard} to escape',
      timing: { action: attack ? 'strike' : 'guard', value: s.hold.leverage }
    };
  }
  if (!help) return { prompt: s.duration > 0 ? s.message : undefined };
  if (threatening(a)) {
    return {
      prompt: a.move === 'grapple' ? 'Hold {guard} to stop the grab' : 'Hold {guard} to block',
      timing: { action: 'guard', value: a.age / a.wind }
    };
  }
  if (p.counter > 0 && !p.move && p.stunned <= 0) {
    return {
      prompt: 'Counter with {strike}',
      timing: { action: 'strike', value: p.counter / counterTime }
    };
  }
  if (p.move === 'grapple') return { prompt: 'Hold {strike} to throw' };
  if (s.duration > 0) return { prompt: s.message };
  if (canFinish(s)) return { prompt: 'Hold {strike} to finish' };
  if (s.clock < 5 || !p.move && p.rest > 1.4) return { prompt: 'Hold {strike} to attack' };
  return {};
}

function bars(s: Match): Meter[] {
  const [p, a] = s.players;
  if (s.simple) return [
    { label: 'Your balance', value: p.balance / 100, tone: p.balance < 29 ? 'red' : 'blue' },
    { label: 'Rival balance', value: a.balance / 100, tone: 'red' }
  ];
  const grappling = s.phase === 'tie' || s.phase === 'throw' || s.phase === 'pin';
  const leverage = s.hold.attacker === 0 ? s.hold.leverage : 1 - s.hold.leverage;
  return [
    { label: 'Stamina', value: p.stamina / 100, tone: p.stamina < 23 ? 'red' : 'gold' },
    { label: 'Balance', value: p.balance / 100, tone: p.balance < 29 ? 'red' : 'blue' },
    grappling ? { label: 'Leverage', value: leverage, tone: leverage < 0.34 ? 'red' : 'green' } :
      { label: 'Rival balance', value: a.balance / 100, tone: 'red' }
  ];
}

export function matHud(s: Match, prefs: Pick<Preferences, 'tutorials' | 'immersive'>): Hud {
  const [p, a] = s.players;
  const bout = bouts[s.bout];
  const help = prefs.tutorials && !prefs.immersive;
  const hero = firstName(s);
  const final = s.bout === 3;
  const score = hero + ' ' + p.falls + '  ·  ' + bout.wing + ' ' + a.falls;
  if (s.phase === 'award' || s.phase === 'done') {
    const win = s.leader === 0;
    const call = final && s.age > 1.28 && !s.practice;
    return {
      title: (win ? hero : bout.wing) + ' wins',
      objective: s.finish + '  ·  ' + score,
      stat: final ? (win ? '3rd / 24' : '7th / 24') : undefined,
      detail: final ? 'Second Squad' : undefined,
      speaker: call ? 'Commandant Panchek' : undefined,
      speech: call ? 'Stay where you are, cadets. There is one challenge left.' : undefined,
      prompt: final ? undefined : 'Next  ·  ' + bouts[s.bout + 1].title
    };
  }
  if (s.phase === 'entry') return {
    title: bout.title, objective: hero + ' vs ' + bout.wing + '  ·  ' + bout.style,
    stat: final ? '7th / 24' : 'Bout ' + (s.bout + 1) + ' / 4',
    detail: final ? 'Second Squad' : 'First to four',
    speaker: s.practice ? undefined : 'Violet',
    speech: s.practice || s.simple && !final ? undefined : bout.advice,
    prompt: !help ? undefined : s.simple ? 'Hold {strike} to attack  ·  Hold {guard} to block' :
      '{move} Move  ·  {view} Camera  ·  {skip} Skip',
    hint: help && s.simple ? '{skip} Skip' : undefined
  };
  const hint = help && s.bout === 0 && s.clock < 28 ?
    (s.clock < 11 ? '{guard} Guard  ·  {evade} Dodge' : '{grapple} Grab  ·  Push out or take down') :
    help && s.bout === 2 && s.clock < 7 ? 'A leg lock earns two falls' : undefined;
  const objective = s.simple && s.bout === 2 ? 'Four falls · A lock scores two' : 'First to four falls';
  return {
    title: score, objective: final ? 'Four falls or a leg lock' : objective,
    stat: clock(bout.time - s.clock),
    detail: final ? '7th to 3rd' : 'Bout ' + (s.bout + 1) + ' / 4',
    meters: bars(s), ...(s.simple ? simpleAdvice(s, help) : { prompt: advice(s, help), hint }),
    danger: clamp(Math.max(0.64 * p.impact, (24 - p.balance) / 67))
  };
}

export function matResult(s: Match): Outcome {
  const won = s.leader === 0;
  const wins = s.results.filter(r => r.winner === 0).length;
  const record = s.record;
  return {
    won, rank: won ? 3 : 7, seconds: s.elapsed,
    title: won ? 'Third of twenty-four' : 'Seventh of twenty-four',
    description: won ? firstName(s) + ' beats Second Wing. Second Squad climbs four places.' :
      'Second Wing takes the last bout. Second Squad stays seventh.',
    stats: [
      ['Bouts won', wins + ' / 4'], ['Final bout', String(s.finish)],
      ['Counters', String(record.counters)], ['Takedowns', String(record.throws)],
      ['Escapes', String(record.escapes)], ['Leg locks', String(record.pins)]
    ]
  };
}
