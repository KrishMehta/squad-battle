import type { Hud, Preferences } from '../contracts';
import { destination } from './directions';
import { blockingDoor, stepBack, target, waitingForThread } from './focus';
import { prizes } from './intelligence';
import { chamber, doors } from './plan';
import { adviser } from './recon';
import { distance } from './space';
import { ready, waiting } from './squad';
import { remaining, type Operation } from './state';
import { unauthorised } from './watch';

export const suspicion = (s: Operation) => s.guards.reduce((max, g) => Math.max(max, g.suspicion), 0);
export function heistHud(s: Operation, prefs: Preferences): Hud {
  const p = s.player;
  const room = chamber(p.x, p.z)!;
  const [objective, goal] = destination(s);
  const presenting = s.stage === 'present', dangerous = unauthorised(p);
  const reported = presenting || s.page === 'lectern';
  const alert = suspicion(s);
  const chased = s.guards.some(g => g.pursuing);
  const action = s.page ? undefined : target(s);
  const waitingOnDoor = action?.door && waitingForThread(s.leaves[action.door]);
  const view = prefs.tutorials && !prefs.immersive;
  const readyCount = s.mates.filter(ready).length;
  const orderCount = waiting(s).length;
  const known = s.line.age < s.line.hold && !presenting && s.page !== 'council';
  const selected = s.mates.find(c => c.name === s.selected)!;
  const speaker = !s.plan.set && !s.page ? adviser(s) : undefined;
  let hint = action?.hint;
  if (!action && view && !s.page && doors.some(o => blockingDoor(s, o))) hint = stepBack;
  if (!hint && s.tipTime > 0) hint = s.tip;
  if (!hint && view) {
    if (speaker) hint = '{signal}  Consult ' + speaker + '    {view}  Camera';
    else if (!s.plan.set) hint = s.intro > 12 ? '{signal}  Consult a cadet    {plan}  Plan' : '{move}  Walk    {look}  Look    {view}  Camera';
    else if (s.recon.watching && s.recon.attention > 0.6) hint = 'Studying patrol · Keep the sentry in sight';
    else if (s.stage === 'scout') hint = '{plan}  Map    {signal}  Squad    {light}  Light';
    else if (s.wind > 0) hint = 'Wind cover · ' + Math.ceil(s.wind) + ' s';
    else if (s.assist > 0) hint = 'Retrieval · ' + Math.ceil(s.assist) + ' s';
    else if (s.stage === 'study') hint = '{light}  Light    {signal}  Orders';
    else if (p.crouching) hint = '{left} {right}  Lean    {throw}  Toss stone    {signal}  Squad';
    else if (dangerous) hint = '{crouch}  Sneak    {throw}  Toss stone    {signal}  Squad';
    else if (s.prizes.length) hint = 'In hand · ' + prizes[s.prizes[0]].title;
  }
  const carrying = s.shutters.phase === 'dark' ? ' · Lamps ' + Math.ceil(s.shutters.until - s.time) + ' s' :
    s.carrying ? ' · Map secured' : '';
  const risk = chased ? 'Break sight' : alert > 0.2 ? 'Suspicion' : 'Light';
  const wavedThrough = s.passAt !== undefined && s.time - s.passAt < 13 && s.immunity > 0;
  const status = s.stage === 'planning' ? 'Three hours · 60 points' :
    wavedThrough ? 'Pass accepted · ' + Math.ceil(s.immunity) + ' s' :
      orderCount ? orderCount + ' on signal' : readyCount + '/9 ready' + carrying;
  const checking = s.passAt !== undefined && s.time - s.passAt < 3.12;
  const review = action?.kind === 'chart' && s.trace.length === 3 && s.engaged.length < 2;
  const showGoal = view && !checking && alert < 0.68 && !s.page && s.difficulty !== 'expert' && s.plan.set && (!action || review) &&
    (s.difficulty === 'guided' || s.carrying || s.stage === 'scout' || s.stage === 'study' || s.tipTime <= 0);
  return {
    title: room.name, objective: presenting || s.page ? '' : objective,
    stat: presenting ? '' : remaining(s),
    detail: s.page === 'lectern' ? 'Reported in time' : s.page === 'orders' ? selected.name + ' · ' + Math.round(selected.reserve * 100) + '%' : presenting ? '' : status,
    speech: known ? s.line.line : undefined, speaker: known ? s.line.by : undefined,
    prompt: s.page ? undefined : s.folding > 0 ? 'Rolling the map' : waitingOnDoor ? action?.hint :
      action ? (action.approach ? '' : '{use}  ') + action.label :
      chased ? 'Out of sight  ·  {run}  Run' : !s.plan.set ? '{plan}  Open the plan' : undefined,
    hint: s.page || s.folding > 0 || waitingOnDoor || checking && !action ? undefined : hint,
    reticle: prefs.first && !s.page && (!checking || !!action), danger: reported ? 0 : Math.max(chased ? 0.94 : alert * 0.53, s.limit - s.time < 105 ? 0.38 : 0),
    marker: showGoal && distance(p, goal) > 2 ? { ...goal, label: Math.round(distance(p, goal)) + ' m' } : undefined,
    meters: presenting || s.page ? [] : [
      ...(p.stamina < 0.96 ? [{ label: 'Stamina', value: p.stamina, tone: 'gold' as const }] : []),
      ...(dangerous ? [{ label: risk, value: alert > 0.2 ? alert : s.exposed, tone: alert > 0.2 ? 'red' as const : 'blue' as const }] : [])
    ]
  };
}
