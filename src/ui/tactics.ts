import type { Heist } from '../heist';
import { mapPoint, rallyPoint, routeKey } from '../heist/campus';
import { dossier, posts } from '../heist/intelligence';
import { matched, ward } from '../heist/locks';
import { pageFor, type Prompt } from '../heist/pages';
import { ask, type Operation } from '../heist/state';
import type { Preferences } from '../contracts';
import { button, el, escape, kbd, register, setContents } from './dom';
import { documents, frameSheet } from './investigation';
import { patrolBoard, shutterHit } from './patrol-board';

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

function decisions(page: Prompt, prefs: Preferences) {
  const choices = page.choices.map(b => button(b.key, b.label, b.detail,
    (b.featured ? 'lit ' : '') + (b.key === page.initial ? 'default-action ' : '') +
    (b.key.startsWith('post/') ? 'outpost' : ''), b.disabled)).join('');
  return '<header><span class="eyebrow">' + escape(page.tag) +
    '</span><h2>' + escape(page.heading) + '</h2>' +
    (page.body ? '<p>' + escape(page.body) + '</p>' : '') + '</header>' +
    '<div class="choices scroll">' + choices + '</div>' +
    (page.hint ? '<footer>' + kbd(page.hint, 'heist', prefs.device) + '</footer>' : '');
}

function markup(page: Prompt, prefs: Preferences) {
  const prompt = '<div class="decisions">' + decisions(page, prefs) + '</div>';
  if (!page.art) return prompt;
  if (page.sources) {
    const text = page.sources.map(id => {
      const f = dossier[id];
      return '<h3>' + escape(f.name) + '</h3><p>' + escape(f.text) + '</p>';
    }).join('');
    return '<div class="illustration"><div class="source-text" tabindex="0">' +
      (text || '<p>Select a report to read it here.</p>') + '</div></div>' + prompt;
  }
  const [w, h] = page.art === 'ward' ? [720, 720] : page.art === 'floor' ? [1400, 920] : [2048, 1280];
  const label = page.art === 'shutters' ? 'Select one lamp on each level to cast its wing into shadow' :
    page.art === 'floor' ? 'Point to an open area to direct a squad member' :
    page.art === 'ward' ? 'Turn each ring until the marks align' :
      page.art === 'pair' ? 'The two accounts you have chosen' :
        page.art === 'mount' ? 'Tap to turn the sheet or drag it into the mounts' : 'Select a military outpost';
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
    let drag: { x: number; y: number; id: number } | undefined;
    this.root.addEventListener('pointerdown', e => {
      if (this.game?.mission.s.page !== 'mount' || (e.target as Element).id !== 'vellum') return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      (e.target as Element).setPointerCapture(e.pointerId);
    });
    this.root.addEventListener('pointercancel', () => { drag = undefined; });
    this.root.addEventListener('pointerup', e => {
      if (!drag || drag.id !== e.pointerId || this.game?.mission.s.page !== 'mount') return;
      const size = Math.max(10, el('vellum').offsetWidth * 47 / 2048);
      const x = Math.round((e.clientX - drag.x) / size), y = Math.round((e.clientY - drag.y) / size);
      drag = undefined;
      if (!x && !y) onSelect('rotate');
      for (let i = 0; i < Math.min(8, Math.abs(x)); i++) onSelect(x < 0 ? 'left' : 'right');
      for (let i = 0; i < Math.min(6, Math.abs(y)); i++) onSelect(y < 0 ? 'up' : 'down');
    });
    this.root.addEventListener('click', e => {
      const canvas = e.target as HTMLElement;
      if (canvas.id !== 'vellum' || !this.game) return;
      const r = canvas.getBoundingClientRect();
      const point = this.root.classList.contains('held-map') ?
        this.game.atlas.project(e.clientX / innerWidth, e.clientY / innerHeight, this.game.camera) :
        [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
      if (!point) return;
      const [x, y] = point;
      const { s } = this.game.mission;
      if (s.page === 'shutters') {
        const key = shutterHit(x, y);
        if (key) onSelect(key);
      } else if (s.page === 'compare') {
        const id = s.recon.documents[x < 0.5 ? 0 : 1];
        if (id) onSelect('source/' + id);
      } else if (s.page === 'chart') {
        const i = posts.findIndex(([, u, v]) => Math.hypot((u - x) * 1.6, v - y) < 0.079);
        if (i >= 0) onSelect('post/' + i);
      } else if (s.page === 'ward') {
        const ring = Math.round((257 - Math.hypot(x - 0.5, y - 0.5) * 720) / 72);
        if (ring >= 0 && ring <= 2) onSelect('ring' + ring);
      } else if (s.page === 'map') {
        const route = routeKey(x, y);
        if (route) return onSelect(route);
        const mark = mapPoint(x, y);
        if (!mark) return;
        if (!s.plan.set) {
          onSelect('wing/' + (mark.x < -21 ? 'West' : mark.x > 21 ? 'East' : 'Centre'));
          return;
        }
        const point = rallyPoint(mark.x, mark.z, s.leaves);
        if (!point) return;
        s.command = { point };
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
    const physical = page.art === 'floor' && prefs.first && !readable && innerWidth >= 980 && innerWidth / innerHeight > 1.16;
    // Swapping the held plan for the flat map keeps the same choices.
    // Let setContents retain focus and scroll across that camera change.
    const layout = s.page + '/' + (page.art ?? '');
    const stamp = JSON.stringify([page, prefs.device, physical]);
    const changed = layout !== this.key;
    if (changed || stamp !== this.previous) {
      this.root.hidden = false;
      this.root.className = 'paper-view pg-' + s.page + (page.art ? ' with-art ' + page.art : '') +
        (s.stage === 'present' ? ' present' : '') + (physical ? ' held-map' : '');
      if (changed) this.root.replaceChildren();
      const buttons = this.root.querySelectorAll<HTMLButtonElement>('.choices button');
      // A cadet can cross a metre boundary between pointerdown and click.
      // Keep the live buttons in place when only status text has changed.
      if (!changed && s.page === 'members' && buttons.length === page.choices.length &&
        page.choices.every((choice, i) => choice.key === buttons[i].dataset.key)) {
        page.choices.forEach((choice, i) => {
          const detail = buttons[i].querySelector('small');
          if (detail && choice.detail) detail.textContent = choice.detail;
          buttons[i].classList.toggle('lit', !!choice.featured);
        });
      } else if (!changed && page.art && !page.sources && this.root.querySelector('#vellum')) {
        // Keep the drawing surface and any pointer capture during a puzzle.
        setContents(this.root.querySelector<HTMLElement>('.decisions')!, decisions(page, prefs));
      } else setContents(this.root, markup(page, prefs));
      this.previous = stamp;
      this.key = layout;
      this.redraw = -1;
      if (changed && prefs.device === 'pad') {
        const first = this.root.querySelector<HTMLElement>('button.default-action:not(:disabled)') ??
          this.root.querySelector<HTMLElement>('button:not(:disabled)');
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    if (page.art && !page.sources && !physical && (this.redraw < 0 || page.art === 'floor' && s.elapsed - this.redraw > 0.21)) {
      this.redraw = s.elapsed;
      const ctx = el<HTMLCanvasElement>('vellum').getContext('2d')!;
      if (page.art === 'shutters') patrolBoard(ctx, s);
      else if (page.art === 'ward') rings(ctx, s);
      else if (page.art === 'pair') documents(ctx, activity);
      else if (page.art === 'mount') frameSheet(ctx, activity);
      else {
        const print = page.art === 'floor' ? activity.atlas.campus(s) : activity.atlas.frontier(s);
        ctx.drawImage(print.map!.image as HTMLCanvasElement, 0, 0);
      }
    }
  }
}
