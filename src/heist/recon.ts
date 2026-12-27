import { advice, aligned, hasAll, leads, linked, questions, reliefFiles, sheetReady, trackChart, type Lead } from './brief';
import { dossier } from './intelligence';
import { head, visibleToPlayer } from './motion';
import type { Field } from './movement';
import { spot } from './plan';
import { angle, distance, heading, limit, relative } from './space';
import { intel, mate, ready, routes, sight, team, type Name } from './squad';
import { ask, caption, record, tip, type Operation } from './state';
import { distract } from './watch';

const gateWatch = {
  West: ['Bel', 'Nell'],
  Centre: ['Orr', 'Ward'],
  East: ['Dale', 'Venn']
};

// Observation uses the cadet's eyes, even when the shoulder camera can see
// past a wall. Keep a guard in view to learn a route, not a live position.
export function studyWatch(s: Operation, dt: number, field: Field) {
  const q = s.recon, p = s.player;
  if (s.page || s.carrying || p.speed > 1.36 || s.marked > 0) {
    q.watching = '';
    q.attention = 0;
    return;
  }
  let watch = '', best = 0.22;
  for (const g of s.guards) {
    if (g.mode !== 'patrol' || q.watched.includes(g.name) || distance(p, g) > 31) continue;
    const at = relative(g, g.yaw, 0, 0, 1.35);
    const bearing = Math.abs(angle(heading(p, g) - p.yaw));
    const pitch = Math.abs(Math.atan2(at.y - head(p).y, distance(p, g)) - p.pitch);
    if (bearing > best || pitch > 0.33 || !visibleToPlayer(p, at, s.leaves, 31)) continue;
    best = bearing;
    watch = g.name;
  }
  if (watch !== q.watching) q.attention = 0;
  q.watching = watch;
  if (!watch) return;
  q.attention += dt;
  if (q.attention < 2.4) return;
  record(q.watched, watch);
  q.watching = '';
  s.markedGuards[watch] = s.time + 9;
  field.cue('paper', undefined, 0.4);
  tip(s, 'Patrol sketched · {plan}  View the route', 3);
}

export function adviser(s: Operation) {
  const p = s.player;
  let best = 0.34, who: Name | undefined;
  for (const c of s.mates) {
    const d = distance(p, c);
    const at = relative(c, c.yaw, 0, 0, 1.58);
    const off = Math.abs(angle(heading(p, c) - p.yaw)) + Math.abs(p.pitch - Math.atan2(at.y - head(p).y, d)) * 0.57;
    if (off >= best || d > 7.4 || !visibleToPlayer(p, at, s.leaves, 7.4)) continue;
    best = off;
    who = c.name;
  }
  return who;
}

export function consult(s: Operation, who: Name, field: Field) {
  s.intro = 30;
  s.recon.adviser = who;
  record(s.recon.consulted, who);
  const c = mate(s, who);
  c.gesture = 1.64;
  c.nod = 0.94;
  c.yaw = heading(c, s.player);
  s.player.gesture = 0.5;
  caption(s, who, advice[who][1], 8);
  ask(s, 'council', 'leads');
  field.cue('signal', c, 0.56);
}

export function nearbyHeaton(s: Operation) {
  const h = mate(s, 'Heaton');
  return ready(h) && !['cast', 'stage', 'brace'].includes(h.order) &&
    distance(h, s.player) <= intel.Heaton.reach && sight(h, head(s.player), s);
}

export function dispatchRelief(s: Operation, field: Field) {
  const q = s.recon;
  if (q.relief !== 'ready') return;
  q.relief = 'sent';
  field.cue('bell', spot(0, 22, 1.54), 0.66);
  for (const [i, name] of gateWatch[q.wing].entries()) {
    const g = s.guards.find(g => g.name === name)!;
    if (!distract(g, spot(i ? 5 : -5, 25), 'relief', 2.1, 77)) continue;
    record(q.taken, name);
    s.markedGuards[name] = s.time + 38;
  }
  caption(s, 'Heaton', q.taken.length === 2 ? 'Both sentries are moving toward the well. Don’t follow them too closely.' :
    q.taken.length === 1 ? 'One answered. The other is still up there.' : 'They know something’s wrong. Neither of them moved.', 4.6);
}

function sign(s: Operation, field: Field, later: boolean) {
  const q = s.recon;
  if (q.relief !== 'open' || !hasAll(s, reliefFiles)) return;
  if (!nearbyHeaton(s)) {
    q.comment = 'Regroup or call Heaton to a spot within nine metres and let them recover.';
    return;
  }
  const h = mate(s, 'Heaton');
  h.reserve -= intel.Heaton.cost;
  h.gesture = 1.2;
  h.tired = 8;
  s.orders++;
  record(s.actions, 'Heaton');
  field.cue('stamp');
  ask(s, '');
  if (q.word !== 2 || q.bell !== 1 || q.destination !== 2) {
    q.relief = 'failed';
    const g = s.guards.find(g => g.name === gateWatch[q.wing][0])!;
    g.recently = 65;
    caption(s, 'Heaton', 'The watch challenged the order. They’ll be looking out for us now.');
    return;
  }
  q.relief = 'ready';
  if (later) caption(s, 'Heaton', 'I’ll call the relief when the map comes off the wall.');
  else dispatchRelief(s, field);
}

function adjust(s: Operation, key: string, field: Field) {
  const q = s.recon;
  if (!sheetReady(s) || q.fitted) return;
  const [x, y] = q.offset;
  if (key === 'rotate') q.rotation = (q.rotation + 1) % 4;
  else if (key === 'left' || key === 'right') q.offset[0] = limit(x + (key === 'left' ? -1 : 1), -4, 4);
  else if (key === 'up' || key === 'down') q.offset[1] = limit(y + (key === 'up' ? -1 : 1), -3, 3);
  else if (key === 'fit') {
    if (!aligned(s)) return;
    q.fitted = true;
    trackChart(s);
    field.cue('metal');
    ask(s, '');
    caption(s, 'Violet', 'The old sheet will drop into place when we take this one down.');
    tip(s, s.engaged.length === 2 ? 'The pins are free. Roll up the chart with a cadet.' :
      s.engaged.length === 1 ? 'Lift the last pin, then bring a cadet to the chart.' :
        'Lift the two brass pins, then bring a cadet to the chart.', 7);
    return;
  }
  field.cue('paper', undefined, 0.5);
}

export function research(s: Operation, key: string, field: Field) {
  const q = s.recon;
  const [action, v] = key.split('/');
  const i = Number(v);
  if (action === 'leads' && s.page === 'evidence') {
    ask(s, 'leads', q.origin);
  } else if (action === 'leads' && (s.page === 'plan' || s.page === 'map' || s.page === 'notes')) {
    q.origin = s.page;
    q.comment = '';
    ask(s, 'leads', s.page);
  } else if (action === 'lead' && (s.page === 'leads' || s.page === 'council') &&
    Object.hasOwn(leads, v)) {
    q.lead = v as Lead;
    q.suggested = false;
    q.comment = '';
    if (s.plan.set) {
      ask(s, '');
      tip(s, q.lead === 'direct' ? 'Following the prize' : 'Tracking · ' + leads[q.lead], 4);
    } else ask(s, 'plan');
  } else if (action === 'council' && !s.plan.set && team.includes(v as Name)) {
    consult(s, v as Name, field);
  } else if (action === 'relief' && s.page === 'leads') {
    q.comment = '';
    ask(s, 'relief', 'leads');
  } else if (s.page === 'relief') {
    q.comment = '';
    if (key === 'guards') q.wing = routes[(routes.indexOf(q.wing) + 1) % routes.length];
    if (key === 'word' || key === 'bell' || key === 'destination') q[key] = (q[key] + 1) % 3;
    if (key === 'send' || key === 'delay') sign(s, field, key === 'delay');
    if (key === 'call') { dispatchRelief(s, field); ask(s, ''); }
  } else if (key === 'evidence' && (s.page === 'leads' || s.page === 'notes' || s.page === 'proof')) {
    if (s.page === 'notes' || s.page === 'proof') q.origin = s.page;
    q.comment = '';
    ask(s, 'evidence', s.page);
  } else if (s.page === 'evidence' && action === 'finding' && questions[i]) {
    q.finding = i;
    q.documents = [];
    q.comment = '';
    ask(s, 'compare', 'evidence');
  } else if (key === 'sources' && (s.page === 'compare' || s.page === 'deduce')) {
    s.text = !s.text;
  } else if (s.page === 'compare') {
    q.comment = '';
    if (action === 'source' && s.read.includes(v) && dossier[v]) {
      if (q.documents.includes(v)) q.documents.splice(q.documents.indexOf(v), 1);
      else {
        if (q.documents.length === 2) q.documents.shift();
        q.documents.push(v);
      }
      field.cue('paper');
    }
    if (key === 'connect' && q.documents.length === 2) {
      if (linked(s, q.finding)) {
        const reading = s.text;
        ask(s, 'deduce', 'compare');
        s.text = reading;
      } else {
        q.comment = 'These accounts don’t establish the link. Select another pair or keep looking.';
        field.cue('back');
      }
    }
  } else if (s.page === 'deduce' && action === 'conclude') {
    if (questions[q.finding].answer === i && linked(s, q.finding)) {
      if (!q.proven.includes(q.finding)) q.proven.push(q.finding);
      field.cue('stamp');
      q.comment = questions[q.finding].result;
      ask(s, 'evidence', q.origin);
    } else {
      q.comment = 'The record says otherwise. Compare both accounts again.';
      ask(s, 'compare', 'evidence');
    }
  } else if (key === 'mount' && (s.page === 'chart' || s.page === 'proof' || s.page === 'replace') && sheetReady(s) && !q.fitted) {
    ask(s, 'mount', s.page);
  } else if (s.page === 'mount') adjust(s, key, field);
  else return false;
  return true;
}
