import type { Hud, Preferences } from '../contracts';
import type { Point } from '../sim/course';
import { target } from './focus';
import { dossier, pins, podium, prizes, table, warMap } from './intelligence';
import { byDoor, chamber, spot } from './plan';
import { distance, relative } from './space';
import { bearer, ready, waiting } from './squad';
import { remaining, type Operation } from './state';
import { unauthorised } from './watch';

export function destination(s: Operation): [string, Point] {
  const p = s.player;
  const room = chamber(p.x, p.z)!;
  const id = room.id;
  const door = (label: string, name: string): [string, Point] => [label, relative(byDoor[name], 0, 0, 0, 1.45)];
  if (!s.plan.set) return ['Plan the operation with Imogen', table];
  const prize = s.plan.target;
  if (s.carrying || s.prizes.includes(prize)) {
    const west = s.plan.exit === 'West', east = s.plan.exit === 'East';
    if (id === 'office') return door('Get out through the ' + (west ? 'waiting room' : east ? 'robing room' : 'gallery'), west ? 'private' : east ? 'cloak' : 'office');
    if (id === 'lobby') return door('Cross to the aides’ rooms', 'lobby');
    if (id === 'aides' || id === 'signal') return door('Return to the gallery', id);
    if (id === 'cloak') return door('Reach the signal tower', 'passage');
    if (id === 'gallery') return door('Find the down stair', west ? 'tower' : east ? 'bells' : 'hall');
    if (id === 'records' || id === 'guard' || id === 'dispatch') return door('Reach the covered walk', id);
    if (id === 'walk') return door('Descend to the court level', west ? 'walkW' : east ? 'walkE' : 'walk');
    if (p.z < 54) return door('Return to the academic arcade', p.x > 26 ? 'armoury' : p.x < -26 ? 'library' : 'court');
    if (id === 'brief') return ['Present the intelligence', podium];
    return door('Reach Battle Brief before the bell', 'brief');
  }
  if (id === 'office') {
    if (!s.items.includes('official') && !s.items.includes('bulletin')) return ['Check the public return on the desk', dossier.official];
    if (!s.items.includes('sealed')) return ['Study the sealed correspondence', dossier.sealed];
    if (!s.items.includes('field')) return ['Search the low cabinet on the west wall', s.drawerOpen ? dossier.field : dossier.drawer];
    if (s.trace.length < 3) return ['Trace the supply route on the military map', warMap];
    if (s.engaged.length < 2) return ['Free the two brass fastenings', pins[s.engaged.includes(0) ? 1 : 0]];
    return [bearer(s) ? 'Roll the map with a squad member' : 'Regroup at the map to take it down', warMap];
  }
  if (prize === 'steel') return ['Find a flight clasp in the stores', dossier.clasp];
  if (prize === 'convoy') return ['Find a convoy ledger in Dispatch', dossier.convoy];
  if (prize === 'seal') return ['Copy the seal in the Registry', dossier.wax];
  const west = s.plan.entry === 'West', east = s.plan.entry === 'East';
  if (id === 'lobby' || id === 'cloak') return door('Unweave the private ward', id === 'lobby' ? 'private' : 'cloak');
  if (id === 'aides' || id === 'signal') return door('Find the side entrance', id === 'aides' ? 'lobby' : 'passage');
  if (id === 'gallery') return door('Enter by ' + (west ? 'the aides’ rooms' : east ? 'the signal tower' : 'the General’s door'), west ? 'aides' : east ? 'signal' : 'office');
  if (p.z < -71.95) return door('Climb to the command gallery', id === 'spiral' ? 'tower' : id === 'servants' ? 'bells' : 'hall');
  if (id === 'records') return door('Find the spiral stair', 'spiral');
  if (id === 'dispatch') return !s.items.includes('key') && !s.items.includes('requisition') ?
    ['Find the bell stair key at the back desk', dossier.requisition] : door('Climb the bell stair', 'servants');
  if (id === 'guard') return door('Slip past the sentry', 'honour');
  if (id === 'walk') return door('Cross the covered walk', west ? 'records' : east ? 'dispatch' : 'guard');
  if (room.room === 'stairs') return ['Climb to the covered walk', spot(p.x, -34, 1.15)];
  if (id === 'lamps' && !s.items.includes('key')) return ['Look for a key on the western desk', dossier.key];
  if (id === 'watch' && !s.items.includes('pump') && !s.leaves.east.released) return ['Cool the latch with steam or ice', dossier.pump];
  if (id === 'library') return door('Cross the stacks to the lamplighters', 'scribe');
  if (id === 'armoury' && !s.items.includes('decree')) return ['The officer left a pass on the table', dossier.decree];
  if (id === 'court' || id === 'lamps' || id === 'watch' || id === 'armoury') return door('Find a route to the command level', west ? 'west' : east ? 'east' : 'grand');
  return door(west ? 'Investigate the western stacks' : east ? 'Search the eastern stores' : 'Cross the court to the grand stair',
    west ? 'library' : east ? 'armoury' : 'court');
}

export const suspicion = (s: Operation) => s.guards.reduce((max, g) => Math.max(max, g.suspicion), 0);
export function heistHud(s: Operation, prefs: Preferences): Hud {
  const p = s.player;
  const room = chamber(p.x, p.z)!;
  const [objective, goal] = destination(s);
  const presenting = s.stage === 'present', dangerous = unauthorised(p);
  const alert = suspicion(s);
  const chased = s.guards.some(g => g.pursuing);
  const action = s.page ? undefined : target(s);
  const view = prefs.tutorials && !prefs.immersive;
  const readyCount = s.mates.filter(ready).length;
  const orderCount = waiting(s).length;
  const known = s.line.age < s.line.hold && !presenting;
  const selected = s.mates.find(c => c.name === s.selected)!;
  let hint = action?.hint;
  if (!hint && s.tipTime > 0) hint = s.tip;
  if (!hint && view) {
    if (!s.plan.set) hint = '{move}  Walk    {look}  Look    {view}  Camera';
    else if (s.stage === 'scout') hint = '{plan}  Map    {signal}  Squad    {light}  Light';
    else if (s.wind > 0) hint = 'Wind cover · ' + Math.ceil(s.wind) + ' s';
    else if (s.assist > 0) hint = 'Retrieval · ' + Math.ceil(s.assist) + ' s';
    else if (s.stage === 'study') hint = '{light}  Light    {signal}  Orders';
    else if (p.crouching) hint = '{left} {right}  Lean    {throw}  Toss stone    {signal}  Squad';
    else if (dangerous) hint = '{crouch}  Sneak    {throw}  Toss stone    {signal}  Squad';
    else if (s.prizes.length) hint = 'In hand · ' + prizes[s.prizes[0]].title;
  }
  const carrying = s.carrying ? ' · Map secured' : '';
  const risk = chased ? 'Break sight' : alert > 0.2 ? 'Suspicion' : 'Light';
  const status = s.stage === 'planning' ? 'Three hours · 60 points' : orderCount ? orderCount + ' on signal' :
    readyCount + '/9 ready' + carrying;
  const showGoal = view && !s.page && s.difficulty !== 'expert' && s.plan.set && !action &&
    (s.difficulty === 'guided' || s.carrying || s.stage === 'scout' || s.stage === 'study' || s.tipTime <= 0);
  return {
    title: room.name, objective: presenting || s.page ? '' : objective,
    stat: presenting ? '' : remaining(s),
    detail: s.page === 'orders' ? selected.name + ' · ' + Math.round(selected.reserve * 100) + '%' : presenting ? '' : status,
    speech: known ? s.line.line : undefined, speaker: known ? s.line.by : undefined,
    prompt: s.page ? undefined : s.folding > 0 ? 'Rolling the map' : action ? '{use}  ' + action.label :
      chased ? 'Out of sight  ·  {run}  Run' : !s.plan.set ? '{plan}  Open the plan' : undefined,
    hint: s.page || s.folding > 0 ? undefined : hint,
    reticle: prefs.first && !s.page, danger: Math.max(chased ? 0.94 : alert * 0.53, s.limit - s.time < 105 ? 0.38 : 0),
    marker: showGoal && distance(p, goal) > 2 ? { ...goal, label: Math.round(distance(p, goal)) + ' m' } : undefined,
    meters: presenting || s.page ? [] : [
      ...(p.stamina < 0.96 ? [{ label: 'Stamina', value: p.stamina, tone: 'gold' as const }] : []),
      ...(dangerous ? [{ label: risk, value: alert > 0.2 ? alert : s.exposed, tone: alert > 0.2 ? 'red' as const : 'blue' as const }] : [])
    ]
  };
}
