import type { Point } from '../sim/course';
import { nextClue } from './brief';
import { insideRelease, rollReach } from './focus';
import { dossier, pins, podium, table, warMap } from './intelligence';
import { compared } from './investigation';
import { byDoor, chamber, chambers, openings, spot, type Chamber, type Opening, type PlanPoint } from './plan';
import { distance, type Leaves } from './space';
import { bearer, type Way } from './squad';
import type { Operation } from './state';

export type Goal = [string, Point];
type Link = { gate: Opening; to: Chamber };
const links = new Map<Chamber, Link[]>(chambers.map(r => [r, []]));
for (const gate of openings) {
  const dx = gate.side ? 0.5 : 0, dz = gate.side ? 0 : 0.5;
  const a = chamber(gate.x - dx, gate.z - dz)!;
  const b = chamber(gate.x + dx, gate.z + dz)!;
  links.get(a)!.push({ gate, to: b });
  links.get(b)!.push({ gate, to: a });
}

const galleryDoor: Record<Way, string> = { West: 'aides', Centre: 'office', East: 'signal' };
const wing: Record<string, Way> = {
  west: 'West', walkW: 'West', tower: 'West', spiral: 'West', private: 'West',
  grand: 'Centre', walk: 'Centre', hall: 'Centre', honour: 'Centre', office: 'Centre',
  east: 'East', walkE: 'East', bells: 'East', servants: 'East', cloak: 'East'
};

// The plan applies at the next junction. Once inside a stair or side room,
// finish crossing it even if the squad used a different route to get there.
export function routeTo(p: PlanPoint, goal: PlanPoint, way: Way, leaves?: Leaves): Link[] {
  const start = chamber(p.x, p.z)!, end = chamber(goal.x, goal.z)!;
  if (!start || !end || start === end) return [];
  // An unlocked door within a few steps is a shortcut, even on a side route.
  const direct = start.id === 'gallery' && leaves?.office.released && leaves.office.frozen <= 0 &&
    distance(p, byDoor.office) <= 3;
  const entrance = direct ? 'office' : galleryDoor[way];
  const pending = new Set([start]);
  const cost = new Map([[start, 0]]);
  const previous = new Map<Chamber, { room: Chamber; link: Link }>();
  while (pending.size) {
    let room = start, best = Infinity;
    for (const q of pending) {
      const n = cost.get(q)!;
      if (n < best) { best = n; room = q; }
    }
    pending.delete(room);
    if (room === end) break;
    const here = previous.get(room)?.link.gate ?? p;
    for (const link of links.get(room)!) {
      const { gate, to } = link;
      if (room.id === 'gallery' && end.id === 'office' && gate.id !== entrance) continue;
      const stair = room.room === 'stairs';
      const committed = room === start && (stair || ['aides', 'lobby', 'cloak', 'signal'].includes(room.id));
      const wrongWing = wing[gate.id] && wing[gate.id] !== way && !committed &&
        !(to === end && to.room === 'stairs') && !(room.id === 'lobby' || room.id === 'cloak') && room !== end;
      const metres = distance(here, gate) + (to === end ? distance(gate, goal) : 0);
      const detour = room.id === 'academic' && end.base > 0 &&
        (way === 'West' ? gate.id !== 'library' : way === 'East' ? gate.id !== 'armoury' : gate.id !== 'court');
      const n = best + metres + 4 + (gate.door ? 6 : 0) + (wrongWing ? 310 : 0) + (detour ? 92 : 0);
      if (n >= (cost.get(to) ?? Infinity)) continue;
      previous.set(to, { room, link });
      cost.set(to, n);
      pending.add(to);
    }
  }
  const route: Link[] = [];
  for (let r = end; previous.has(r);) {
    const v = previous.get(r)!;
    route.unshift(v.link);
    r = v.room;
  }
  return route;
}

export function returning(s: Operation) {
  return s.carrying || s.prizes.includes(s.plan.target) && (s.plan.target !== 'garrison' || compared(s));
}

export function objective(s: Operation): Goal {
  if (!s.plan.set) return ['Plan the operation with Imogen', table];
  if (returning(s)) return ['Present the intelligence at Battle Brief', podium];
  const clue = nextClue(s);
  if (clue) return [clue.title, clue.file];
  switch (s.plan.target) {
    case 'steel': return ['Find a flight clasp in the stores', dossier.clasp];
    case 'convoy': return ['Find the convoy ledger in Dispatch', dossier.convoy];
    case 'seal': return ['Copy the seal in the Registry', dossier.wax];
  }
  const traced = s.trace.length === 3;
  if (!traced || s.proof.at(-1) === 0) {
    if (!s.items.includes('official') && !s.items.includes('bulletin')) return ['Check the public return on the desk', dossier.official];
    if (!traced && !s.items.includes('sealed') && !s.items.includes('field')) return ['Study the sealed correspondence', dossier.sealed];
    if (!s.items.includes('field')) return ['Search the low cabinet on the west wall', s.drawerOpen ? dossier.field : dossier.drawer];
  }
  if (!traced) return ['Trace the supply route on the military map', warMap];
  if (s.engaged.length < 2) return ['Free the two brass fastenings', pins[s.engaged.includes(0) ? 1 : 0]];
  if (distance(s.player, warMap) > rollReach) return ['Move closer to the centre of the chart', warMap];
  return [bearer(s) ? 'Roll the map with a squad member' : 'Regroup at the map to take it down', warMap];
}

function prerequisite(s: Operation, gate: Opening): Goal | undefined {
  if (gate.id === 'east' && !s.items.includes('pump')) return ['Turn the valve or signal Ridoc', dossier.pump];
  if (s.items.includes('key') || s.items.includes('requisition')) return;
  if (gate.id === 'west') return ['Find the key on the western desk', dossier.key];
  if (gate.id === 'servants') return ['Look for the stair key at the back desk', dossier.requisition];
}

export function course(s: Operation) {
  const goal = objective(s);
  const way = returning(s) ? s.plan.exit : s.plan.entry;
  const path = routeTo(s.player, goal[1], way, s.leaves);
  const gate = path[0]?.gate;
  const lock = gate?.door && !s.leaves[gate.id].released && !insideRelease(s.player, gate) ? gate.lock : undefined;
  // End the map's line in this room until the next gate can be opened.
  const local = lock && prerequisite(s, gate);
  return local ? { goal: local, path: [] } : { goal, path, lock };
}

export function destination(s: Operation): Goal {
  const { goal, path, lock } = course(s);
  if (!path.length || !s.plan.set) return goal;
  const { gate, to } = path[0];
  const p = s.player;
  const room = chamber(p.x, p.z)!;
  if (room.id === 'spiral') {
    const down = gate.id === 'spiral';
    if (down ? p.z < -86 : p.z > -80) {
      const z = (down ? p.z < -87.2 : p.z > -78.8) && p.x > -42 ? down ? -90 : -76 : down ? -77 : -89;
      return [down ? 'Follow the spiral down' : 'Follow the spiral around the tower', spot(-45, z, 1.2)];
    }
  }
  const mark = spot(gate.x, gate.z, 1.32);
  const stair = room.room === 'stairs' || to.room === 'stairs';
  let title = 'Go to ' + to.name;
  if (lock === 'ward') title = 'Unweave the ward at the ' + gate.name.toLowerCase();
  else if (lock === 'seal' && !s.items.includes('decree') && !s.items.includes('wax')) title = 'Ask Sawyer to open the officers’ gate';
  else if (stair) title = (p.z > gate.z ? 'Climb to ' : 'Descend to ') + to.name;
  else if (to.id === 'brief') title = 'Reach Battle Brief before the bell';
  else if (to.id === 'office') title = 'Enter the General’s office';
  else if (room.id === 'office') title = 'Escape through ' + to.name;
  return [title, mark];
}
