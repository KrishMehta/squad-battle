import { PerspectiveCamera, Vector3 } from 'three';

import type { Hud, Leg, Preferences } from '../contracts';
import { buttonName } from '../controls';
import { el, escape, icons, kbd } from './dom';

const touchActions = {
  race: ['follow', 'brake', 'use', 'surge', 'brace'],
  mats: ['evade', 'guard', 'grapple', 'heavy', 'strike'],
  heist: ['crouch', 'light', 'peek', 'run', 'use']
};
const hold = (action: string, label: string, content = '', cl = '') =>
  '<button class="' + cl + '" data-hold="' + action + '" aria-label="' + label + '">' + (content || label) + '</button>';

export class Overlay {
  private root = el('hud');
  private touch = el('touch');
  private layout = '';
  private last = '';
  private marker = document.createElement('div');
  private target = new Vector3();
  private guideLayout = '';
  private guideBounds: { left: number; right: number; limit: number; above: boolean }[] = [];
  private level = -1;

  constructor() {
    this.marker.id = 'bearing';
    this.marker.innerHTML = '<i></i><span></span>';
    this.root.append(this.marker);
    this.root.insertAdjacentHTML('beforeend', '<div id="vitals"></div>');
  }

  clear() {
    this.root.hidden = this.touch.hidden = true;
    this.layout = this.last = this.guideLayout = '';
    el('edge').style.opacity = '0';
    this.level = -1;
  }

  private controls(leg: Leg, prefs: Preferences, panel: string, intro: boolean) {
    const active = prefs.device === 'touch';
    this.touch.hidden = !active;
    const menu = !!panel;
    const inspect = panel === 'inspect';
    if (!active) return;
    // Keep pointer capture on the stick and action buttons when Skip disappears.
    this.touch.toggleAttribute('data-intro', intro);
    const simple = leg === 'mats' && prefs.simpleMats;
    const stamp = [leg, menu, inspect, simple].join('/');
    if (stamp === this.layout) return;
    this.layout = stamp;
    const key = (name: string) => hold(name, buttonName(name, leg, 'touch'));
    const actions = simple ? ['guard', 'strike'] : touchActions[leg];
    const cast = leg === 'heist' ? '<div class="actions auxiliary">' + ['left', 'right', 'throw', 'signal'].map(key).join('') + '</div>' : '';
    const centre = hold('centre', 'Centre', icons.diamond);
    this.touch.innerHTML = '<div class="lens">' +
      hold('pause', 'Pause', icons.pause) + hold('view', 'Switch view', icons.view) +
      (inspect ? centre : menu ? '' : centre + hold('shoulder', 'Switch shoulder', icons.arrow) +
        (leg === 'heist' ? hold('plan', 'Plan', icons.map) : '')) +
      '</div>' + (menu ? '' : '<div class="stick" data-hold="stick"><i></i></div>' + cast +
        '<div class="actions primary' + (simple ? ' sparring' : '') + '">' + actions.map(key).join('') + '</div>' +
        (leg === 'heist' ? '' : hold('skip', 'Skip', '', 'skip')));
  }

  // Keep the direction indicator clear of the actual text and controls.
  // Measure only when their layout changes, never for each tick of a gauge.
  private guideY(x: number, y: number, data: Hud) {
    const layout = [this.layout, this.touch.hidden, this.root.className, innerWidth, innerHeight, data.title, data.objective,
      data.detail, data.speaker, data.speech, data.prompt, data.hint, data.meters?.map(m => m.label)].join('|');
    if (this.guideLayout !== layout) {
      this.guideLayout = layout;
      const mark = this.marker.getBoundingClientRect();
      const dx = mark.width / 2 + 5, dy = mark.height / 2 + 6;
      this.guideBounds.length = 0;
      const reserve = (root: HTMLElement, selector: string, above: boolean) => {
        for (const item of root.querySelectorAll(selector)) {
          const box = item.getBoundingClientRect();
          if (!box.width || !box.height) continue;
          this.guideBounds.push({
            left: (box.left - dx) * 100 / innerWidth, right: (box.right + dx) * 100 / innerWidth,
            limit: (above ? box.bottom + dy : box.top - dy) * 100 / innerHeight, above
          });
        }
      };
      reserve(this.root, '.place, .time', true);
      reserve(this.root, '.foot, .meters', false);
      if (innerWidth <= innerHeight) reserve(el('game'), '#turn', true);
      if (!this.touch.hidden) {
        reserve(this.touch, '.lens', true);
        reserve(this.touch, '.stick, .actions', false);
      }
    }
    let top = 0, bottom = 100;
    for (const box of this.guideBounds) {
      if (x < box.left || x > box.right) continue;
      if (box.above) top = Math.max(top, box.limit);
      else bottom = Math.min(bottom, box.limit);
    }
    return Math.max(top, Math.min(y, bottom));
  }

  draw(leg: Leg, prefs: Preferences, data: Hud, camera: PerspectiveCamera, panel: string) {
    const open = !!panel, small = prefs.immersive;
    this.controls(leg, prefs, panel, !!data.prompt?.includes('{skip}') || !!data.hint?.includes('{skip}'));
    const timing = data.timing;
    if (this.touch.dataset.cue !== timing?.action) {
      if (timing) this.touch.dataset.cue = timing.action;
      else delete this.touch.dataset.cue;
    }
    this.root.hidden = false;
    this.root.className = 'stage-' + leg + (small ? ' immersive' : '') + (open ? ' dialogue ' + panel : '');
    const fmt = (text?: string) => text ? kbd(text, leg, prefs.device) : '';
    const risk = Math.round(100 * (data.danger ?? 0));
    if (risk !== this.level) {
      this.level = risk;
      el('edge').style.opacity = (risk / 105).toFixed(2);
    }
    const status = data.stat ? '<div class="time">' + (leg === 'heist' ? icons.clock : '') +
      '<span>' + escape(data.stat) + '</span>' + (data.detail ? '<small>' + escape(data.detail) + '</small>' : '') + '</div>' : '';
    const meters = (data.meters ?? []).map(m => '<div class="gauge ' + (m.tone ?? 'gold') + '"><span>' +
      escape(m.label) + '</span><i><b style="width:' + Math.round(Math.min(1, Math.max(0, m.value)) * 100) + '%"></b></i></div>').join('');
    const meter = timing ? '<i id="timing-fill"></i>' : '';
    const promptClass = timing ? ' timing ' + timing.action : '';
    const skipButton = prefs.device === 'touch' && data.hint === '{skip} Skip';
    const prompts = [
      data.prompt && '<div class="prompt' + promptClass + '">' + fmt(data.prompt) + meter + '</div>',
      data.hint && !small && !skipButton && '<div class="hint">' + fmt(data.hint) + '</div>'
    ].filter(Boolean).join('');
    const speech = data.speech ? '<div class="words"><b>' + escape(data.speaker ?? '') + '</b><span>' + fmt(data.speech) + '</span></div>' : '';
    const markup = '<div class="place"><span>' + escape(data.title) + '</span><small>' + fmt(data.objective) +
      '</small></div>' + status + (meters ? '<div class="meters">' + meters + '</div>' : '') +
      (data.reticle ? '<i class="reticle' + (data.prompt ? ' found' : '') + '"></i>' : '') +
      '<div class="foot">' + speech + prompts + '</div>';
    if (markup !== this.last) {
      el('vitals').innerHTML = markup;
      this.last = markup;
    }
    // Advancing the warning should not rebuild the score and controls.
    if (timing && data.prompt) el('timing-fill').style.transform = 'scaleX(' + timing.value + ')';
    const mark = data.marker;
    this.marker.hidden = !mark || open || small && leg !== 'race';
    if (!this.marker.hidden && mark) {
      const point = this.target.copy(mark).applyMatrix4(camera.matrixWorldInverse);
      const behind = point.z > -0.03;
      if (behind) point.z = -0.03;
      point.applyMatrix4(camera.projectionMatrix);
      const edge = Math.max(1, Math.abs(point.x) / 0.85, Math.abs(point.y) / 0.67);
      const x = (point.x / edge + 1) * 50;
      const y = (1 - point.y / edge) * 50;
      const label = this.marker.lastElementChild!;
      if (label.textContent !== mark.label) label.textContent = mark.label;
      const top = leg === 'heist' ? this.guideY(x, y, data) : y;
      const displaced = top !== y && !behind && edge <= 1;
      Object.assign(this.marker.style, { left: x + '%', top: top + '%' });
      this.marker.className = behind || edge > 1 || displaced ? 'outside' : '';
      const angle = displaced ? Math.sign(y - top) * Math.PI / 2 : Math.atan2(-point.y * innerHeight, point.x * innerWidth);
      this.marker.style.setProperty('--angle', angle + 'rad');
    }
  }
}
