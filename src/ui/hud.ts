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
  private level = -1;

  constructor() {
    this.marker.id = 'bearing';
    this.marker.innerHTML = '<i></i><span></span>';
    this.root.append(this.marker);
    this.root.insertAdjacentHTML('beforeend', '<div id="vitals"></div>');
  }

  clear() {
    this.root.hidden = this.touch.hidden = true;
    this.layout = this.last = '';
    el('edge').style.opacity = '0';
    this.level = -1;
  }

  private controls(leg: Leg, prefs: Preferences, menu: boolean, intro: boolean) {
    const active = prefs.device === 'touch';
    this.touch.hidden = !active;
    const stamp = [leg, active, menu, intro].join('/');
    if (!active || stamp === this.layout) return;
    this.layout = stamp;
    const key = (name: string) => hold(name, buttonName(name, leg, 'touch'));
    const cast = leg === 'heist' ? '<div class="actions auxiliary">' + ['left', 'right', 'throw', 'signal'].map(key).join('') + '</div>' : '';
    const centre = hold('centre', 'Centre', icons.diamond);
    this.touch.innerHTML = '<div class="lens">' +
      hold('pause', 'Pause', icons.pause) + hold('view', 'Switch view', icons.view) +
      (menu ? '' : centre + hold('shoulder', 'Switch shoulder', icons.arrow) +
        (leg === 'heist' ? hold('plan', 'Plan', icons.map) : '')) +
      '</div>' + (menu ? '' : '<div class="stick" data-hold="stick"><i></i></div>' + cast +
        '<div class="actions primary">' + touchActions[leg].map(key).join('') + '</div>' +
        (intro ? hold('skip', 'Skip', '', 'skip') : ''));
  }

  draw(leg: Leg, prefs: Preferences, data: Hud, camera: PerspectiveCamera, panel: string) {
    const open = !!panel, small = prefs.immersive;
    this.controls(leg, prefs, open, !!data.prompt?.includes('{skip}'));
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
    const prompts = [data.prompt && '<div class="prompt">' + fmt(data.prompt) + '</div>', data.hint && !small &&
      '<div class="hint">' + fmt(data.hint) + '</div>'].filter(Boolean).join('');
    const speech = data.speech ? '<div class="words"><b>' + escape(data.speaker ?? '') + '</b><span>' + fmt(data.speech) + '</span></div>' : '';
    const markup = '<div class="place"><span>' + escape(data.title) + '</span><small>' + fmt(data.objective) +
      '</small></div>' + status + (meters ? '<div class="meters">' + meters + '</div>' : '') +
      (data.reticle ? '<i class="reticle' + (data.prompt ? ' found' : '') + '"></i>' : '') +
      '<div class="foot">' + speech + prompts + '</div>';
    if (markup !== this.last) {
      el('vitals').innerHTML = markup;
      this.last = markup;
    }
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
      Object.assign(this.marker.style, { left: x + '%', top: y + '%' });
      this.marker.className = behind || edge > 1 ? 'outside' : '';
      this.marker.style.setProperty('--angle', Math.atan2(-point.y * innerHeight, point.x * innerWidth) + 'rad');
      this.marker.lastElementChild!.textContent = mark.label;
    }
  }
}
