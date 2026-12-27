import type { Heist } from '../heist';
import { course } from '../heist/directions';
import { posts } from '../heist/intelligence';
import { matched, ward } from '../heist/locks';
import { pageFor, type Prompt } from '../heist/pages';
import { chamber, spot } from '../heist/plan';
import { openFloor } from '../heist/space';
import { ask, type Operation } from '../heist/state';
import type { Preferences } from '../contracts';
import { button, el, escape, kbd, register, setContents } from './dom';

type Ink = CanvasRenderingContext2D;
const gold = '#ddbc81', ivory = '#fff2c8';
const circle = (c: Ink, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
};
function rings(c: Ink, s: Operation) {
  const w = ward(s, s.ward);
  c.save();
  c.clearRect(0, 0, 720, 720);
  c.translate(360, 360);
  const shade = c.createRadialGradient(0, 0, 40, 0, 0, 345);
  shade.addColorStop(0, '#122435fa'); shade.addColorStop(0.78, '#091623ec'); shade.addColorStop(1, '#15253400');
  c.fillStyle = shade;
  c.fillRect(-360, -360, 720, 720);
  c.strokeStyle = '#856b49';
  c.lineWidth = 2;
  for (const r of [76, 82, 303, 313]) { circle(c, 0, 0, r); c.stroke(); }
  for (let i = 0; i < 3; i++) {
    const radius = 257 - 72 * i;
    const aligned = matched(w, i), selected = w.ring === i;
    const colour = aligned ? '#8fe6e1' : selected ? ivory : '#c5ad80';
    c.strokeStyle = selected ? '#b4874c' : '#473e2f';
    c.lineWidth = selected ? 5 : 2;
    for (const r of [radius - 23, radius + 23]) { circle(c, 0, 0, r); c.stroke(); }
    c.strokeStyle = selected ? '#b591592a' : '#394c5339';
    circle(c, 0, 0, radius);
    c.lineWidth = 42; c.stroke();
    c.lineWidth = 2;
    for (let n = 0; n < 12; n++) {
      c.save();
      c.rotate(n * Math.PI / 6);
      c.translate(0, -radius);
      c.fillStyle = '#73644c'; c.fillRect(-1, -16, 2, 32);
      if (n === w.targets[i]) {
        c.fillStyle = gold; c.shadowColor = gold; c.shadowBlur = 7;
        c.beginPath(); c.moveTo(-14, -34); c.lineTo(14, -34); c.lineTo(0, -16); c.fill();
        c.shadowBlur = 0;
      }
      if (n === w.ticks[i]) {
        c.rotate(Math.PI / 4);
        c.shadowColor = aligned ? '#45b2b2' : gold; c.shadowBlur = 14;
        c.strokeStyle = colour; c.lineWidth = 4; c.strokeRect(-11, -11, 22, 22);
        c.fillStyle = colour; c.fillRect(-5, -5, 10, 10);
      }
      c.restore();
    }
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '600 34px Cinzel Variable, serif';
  c.fillStyle = ivory; c.fillText(['I', 'II', 'III'][w.ring], 0, 4);
  c.restore();
}

function map(c: Ink, activity: Heist, floor: boolean) {
  const s = activity.mission.s;
  c.drawImage(activity.env.art.sheets.get(floor ? 'campus' : 'war')!.canvas, 0, 0);
  if (!floor) {
    let start: number[] | undefined;
    for (const i of s.trace) {
      const [, u, v] = posts[i];
      const x = u * 2048, y = v * 1280;
      c.strokeStyle = '#3c6874';
      c.lineWidth = 7;
      circle(c, x, y, 45);
      c.stroke();
      if (start) {
        c.beginPath();
        c.moveTo(start[0], start[1]);
        c.lineTo(x, y);
        c.stroke();
      }
      start = [x, y];
    }
    return;
  }
  const pin = (p: { x: number; z: number }, colour: string, r: number, yaw?: number) => {
    c.save();
    c.translate(700 + p.x * 7, 530 + p.z * 2.86);
    c.fillStyle = colour; c.strokeStyle = '#fff0c8'; c.lineWidth = 2.5;
    if (yaw != null) {
      c.rotate(yaw);
      c.beginPath();
      c.moveTo(0, -r * 1.6); c.lineTo(r, r); c.lineTo(0, r * 0.55); c.lineTo(-r, r); c.closePath();
    } else circle(c, 0, 0, r);
    c.fill(); c.stroke();
    c.restore();
  };
  const { goal: [, goal], path } = course(s);
  c.save();
  if (s.plan.set && s.difficulty !== 'expert') {
    c.save();
    c.beginPath();
    c.strokeStyle = '#184975ad';
    c.lineWidth = 3.4;
    c.setLineDash([9, 6]);
    for (const p of [s.player, ...path.map(link => link.gate), goal]) c.lineTo(700 + p.x * 7, 530 + p.z * 2.86);
    c.stroke();
    c.restore();
  }
  c.strokeStyle = '#622f25';
  c.lineWidth = 4;
  circle(c, 700 + goal.x * 7, 530 + goal.z * 2.86, 20);
  c.stroke();
  c.restore();
  for (const m of s.mates) pin(m, '#ab7928', 6.4);
  for (const g of s.guards) {
    const full = s.items.includes('watchlist');
    if (!full && !(s.markedGuards[g.name] > s.time)) continue;
    if (full) {
      c.save();
      c.beginPath();
      c.strokeStyle = '#95391f9d';
      c.lineWidth = 3; c.setLineDash([5, 8]);
      for (const p of g.patrol) c.lineTo(700 + p.x * 7, 530 + p.z * 2.86);
      c.closePath(); c.stroke(); c.restore();
    }
    pin(g, '#9c2924', 9, g.yaw);
  }
  pin(s.player, '#184975', 17, s.player.yaw);
}

function markup(page: Prompt, prefs: Preferences) {
  const choices = page.choices.map(b => button(b.key, b.label, b.detail,
    (b.featured ? 'lit ' : '') + (b.key.startsWith('post/') ? 'outpost' : ''), b.disabled)).join('');
  const prompt = '<div class="decisions"><header><span class="eyebrow">' + escape(page.tag) +
    '</span><h2>' + escape(page.heading) + '</h2></header>' +
    (page.body ? '<p>' + escape(page.body) + '</p>' : '') +
    '<div class="choices scroll">' + choices + '</div>' +
    (page.hint ? '<footer>' + kbd(page.hint, 'heist', prefs.device) + '</footer>' : '') + '</div>';
  if (!page.art) return prompt;
  const [w, h] = page.art === 'ward' ? [720, 720] : page.art === 'floor' ? [1400, 920] : [2048, 1280];
  const label = page.art === 'floor' ? 'Point to an open area to direct a squad member' :
    page.art === 'ward' ? 'Turn each ring until the marks align' : 'Select a military outpost';
  return '<div class="illustration"><canvas id="vellum" width="' + w + '" height="' + h + '" aria-label="' +
    label + '"></canvas></div>' + prompt;
}

export class TacticalUI {
  readonly root = el('dialog');
  private previous = '';
  private key = '';
  private redraw = -1;
  private game?: Heist;
  constructor(onSelect: (key: string) => void) {
    register(this.root, onSelect);
    this.root.addEventListener('click', e => {
      const canvas = e.target as HTMLElement;
      if (canvas.id !== 'vellum' || !this.game) return;
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      const { s } = this.game.mission;
      if (s.page === 'chart') {
        const i = posts.findIndex(([, u, v]) => Math.hypot((u - x) * 1.6, v - y) < 0.079);
        if (i >= 0) onSelect('post/' + i);
      } else if (s.page === 'ward') {
        const ring = Math.round((257 - Math.hypot(x - 0.5, y - 0.5) * 720) / 72);
        if (ring >= 0 && ring <= 2) onSelect('ring' + ring);
      } else if (s.page === 'map' && s.plan.set) {
        const px = (x * 1400 - 700) / 7, pz = (y * 920 - 530) / 2.86;
        const room = chamber(px, pz);
        if (!room || !openFloor(px, pz, s.leaves)) return;
        s.command = { point: spot(px, pz) };
        ask(s, 'members', 'map');
        this.previous = '';
      }
    });
  }

  hide() {
    this.root.hidden = true;
    this.root.replaceChildren();
    this.previous = this.key = '';
    this.game = undefined;
  }

  draw(activity: Heist, prefs: Preferences, readable: boolean) {
    const s = activity.mission.s;
    const page = pageFor(s, prefs.first, readable);
    if (!page) {
      if (!this.root.hidden) this.hide();
      return;
    }
    this.game = activity;
    const layout = s.page + '/' + (page.art ?? '');
    const stamp = JSON.stringify([page, prefs.device]);
    const changed = layout !== this.key;
    if (changed || stamp !== this.previous) {
      this.root.hidden = false;
      this.root.className = 'paper-view pg-' + s.page + (page.art ? ' with-art ' + page.art : '') +
        (s.stage === 'present' ? ' present' : '');
      if (changed) this.root.replaceChildren();
      setContents(this.root, markup(page, prefs));
      this.previous = stamp;
      this.key = layout;
      this.redraw = -1;
      if (changed && prefs.device === 'pad') {
        this.root.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
      }
    }
    if (page.art && (this.redraw < 0 || s.elapsed - this.redraw > 0.1)) {
      this.redraw = s.elapsed;
      const ctx = el<HTMLCanvasElement>('vellum').getContext('2d')!;
      if (page.art === 'ward') rings(ctx, s);
      else map(ctx, activity, page.art === 'floor');
    }
  }
}
