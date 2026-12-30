import type { Options } from './archive';
import type { Action, Device, Input, Leg } from './contracts';

type Instant = 'view' | 'pause' | 'shoulder' | 'full' | 'galleryBack' | 'galleryNext' | 'zoom' | 'spin' | 'audio' | 'board';
type Button = Action | Instant;
type MapKey = Record<string, Button>;
type Layer = 'game' | 'panel' | 'menu' | 'gallery' | 'wait';
export interface Hooks {
  input(device: Device): void;
  activate(): void;
  mode(): Layer;
  stage(): Leg;
  options(): Options;
  act(key: Instant | 'back'): void;
  nav(key: 'up' | 'down' | 'left' | 'right' | 'confirm'): void;
  inspect(x: number, y: number, z: number): void;
}

const common: MapKey = {
  KeyV: 'view', KeyH: 'shoulder', KeyP: 'pause', KeyZ: 'centre', KeyB: 'board', Enter: 'confirm',
  Escape: 'back', Backspace: 'back', KeyU: 'audio', F11: 'full'
};
const keys: Record<Leg, MapKey> = {
  race: { ShiftLeft: 'surge', ShiftRight: 'surge', Space: 'brace', KeyG: 'follow',
    ControlLeft: 'brake', ControlRight: 'brake', KeyB: 'brake', KeyE: 'use', Enter: 'skip' },
  mats: { KeyJ: 'strike', KeyK: 'heavy', KeyL: 'guard', KeyE: 'grapple', Space: 'evade',
    ShiftLeft: 'guard', ShiftRight: 'guard', Enter: 'skip' },
  heist: { ShiftLeft: 'run', ShiftRight: 'run', KeyC: 'crouch', KeyE: 'use', KeyF: 'light', KeyO: 'peek',
    KeyX: 'throw', Tab: 'signal', KeyQ: 'left', KeyR: 'right', KeyM: 'plan', KeyT: 'focus', Enter: 'use', KeyG: 'skip' }
};

const shared: MapKey = { 8: 'board', 9: 'pause', 11: 'centre', 12: 'view', 15: 'shoulder' };
const pad: Record<Leg, MapKey> = {
  race: { 0: 'brace', 1: 'brake', 2: 'use', 3: 'skip', 4: 'follow', 5: 'surge', 6: 'brake', 7: 'surge' },
  mats: { 0: 'strike', 1: 'evade', 2: 'heavy', 3: 'grapple', 4: 'guard', 5: 'grapple', 6: 'guard', 7: 'heavy', 13: 'skip' },
  heist: { 0: 'use', 1: 'crouch', 2: 'light', 3: 'signal', 4: 'left', 5: 'right',
    6: 'peek', 7: 'run', 10: 'run', 13: 'plan', 14: 'throw' }
};
const labels: Record<Device, Record<string, string>> = {
  keys: {
    move: 'WASD', look: 'Drag', view: 'V', shoulder: 'H', centre: 'Z', skip: 'Enter', pause: 'Esc',
    surge: 'Shift', brace: 'Space', follow: 'G', brake: 'B', strike: 'J', heavy: 'K', guard: 'Shift',
    evade: 'Space', grapple: 'E', run: 'Shift', crouch: 'C', use: 'E', peek: 'O', left: 'Q', right: 'R',
    light: 'F', throw: 'X', signal: 'Tab', plan: 'M', focus: 'T', confirm: 'Enter', back: 'Esc'
  },
  pad: {
    move: 'Left stick', look: 'Right stick', view: 'D-pad ↑', shoulder: 'D-pad →', centre: 'R3', pause: 'Menu',
    skip: 'Y', surge: 'RT', brace: 'A', follow: 'LB', brake: 'LT', strike: 'A', heavy: 'X', guard: 'LT',
    evade: 'B', grapple: 'Y', run: 'RT', crouch: 'B', use: 'A', peek: 'LT', left: 'LB', right: 'RB',
    light: 'X', throw: 'D-pad ←', signal: 'Y', plan: 'D-pad ↓', focus: 'A', confirm: 'A', back: 'B'
  },
  touch: {
    move: 'Stick', look: 'Drag', view: 'View', shoulder: 'Side', centre: 'Centre', pause: 'Ⅱ',
    skip: 'Skip', surge: 'Surge', brace: 'Brace', follow: 'Guide', brake: 'Brake', strike: 'Strike',
    heavy: 'Heavy', guard: 'Guard', evade: 'Dodge', grapple: 'Grab', run: 'Run', crouch: 'Low',
    use: 'Use', peek: 'Peek', left: 'Lean L', right: 'Lean R', light: 'Light', throw: 'Toss', signal: 'Squad',
    plan: 'Plan', focus: 'Text', confirm: 'OK', back: 'Back'
  }
};
export function buttonName(key: string, leg: Leg, device: Device) {
  if (key === 'rotate') return labels[device].look;
  if (device === 'pad' && key === 'use' && leg === 'race') return 'X';
  if (device === 'pad' && key === 'skip' && leg === 'mats') return 'D-pad ↓';
  if (device === 'keys' && key === 'skip' && leg === 'heist') return 'G';
  if (device === 'keys' && key === 'look' && leg === 'heist') return 'Mouse';
  if (device === 'touch' && key === 'use' && leg === 'race') return 'Line';
  return labels[device][key] ?? key;
}
export const labelText = (text: string, leg: Leg, device: Device) =>
  text.replace(/\{([a-z]+)\}/gi, (_, name) => buttonName(name, leg, device));
const dead = (v: number) => Math.abs(v) > 0.16 ? Math.sign(v) * Math.pow((Math.min(1, Math.abs(v)) - 0.16) / 0.84, 1.45) : 0;
const immediate: Button[] = ['view', 'pause', 'back', 'shoulder', 'full', 'audio', 'board'];
const navs = { ArrowDown: 'down', ArrowUp: 'up', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'confirm', Space: 'confirm' } as const;
const directional = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyI', 'KeyJ', 'KeyK', 'KeyL'];
const mark = (node: EventTarget | null) => node instanceof Element ? node.closest<HTMLElement>('[data-hold]') : null;

export class Controls {
  private readonly down = new Set<string>();
  private readonly buttons = new Map<string, Action>();
  private readonly pressed = new Set<Action>();
  private readonly previous = new Set<number>();
  private readonly gameDpad = new Set<number>();
  private movingStick = false;
  private stick = { id: -1, x: 0, y: 0, size: 1, dx: 0, dy: 0 };
  private drag = { id: -1, x: 0, y: 0, moved: false };
  private zoom = { id: -1, x: 0, y: 0 };
  private analog = [0, 0, 0, 0];
  private mouseX = 0;
  private mouseY = 0;
  private menuUntil = 0;
  private lastNav = '';
  private unlocked = false;
  private locking = false;
  private input: Input = { x: 0, y: 0, held: new Set(), pressed: new Set(), lookX: 0, lookY: 0 };
  private device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';

  constructor(readonly canvas: HTMLCanvasElement, readonly hooks: Hooks) {
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', e => {
      this.down.delete(e.code); this.buttons.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('pointerdown', this.begin, { capture: true });
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.release);
    window.addEventListener('pointercancel', this.release);
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('wheel', e => {
      if (hooks.mode() === 'gallery') { e.preventDefault(); hooks.inspect(0, 0, Math.sign(e.deltaY) * 0.14); }
    }, { passive: false });
    document.addEventListener('pointerlockerror', () => { this.locking = false; });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) this.locking = false;
      else if (!this.unlocked && this.hooks.mode() === 'game') this.hooks.act('pause');
      this.unlocked = false;
    });
    window.addEventListener('gamepadconnected', () => this.setDevice('pad'));
  }

  get source() { return this.device; }

  setDevice(mode: Device) {
    if (this.device !== mode) {
      this.device = mode;
      this.hooks.input(mode);
    }
  }

  clear() {
    this.buttons.clear();
    this.down.clear();
    this.pressed.clear();
    this.drag.id = this.zoom.id = this.stick.id = -1;
    this.stick.dx = this.stick.dy = this.mouseX = this.mouseY = 0;
    this.analog.fill(0);
    document.querySelectorAll('[data-held]').forEach(o => o.removeAttribute('data-held'));
    document.documentElement.style.setProperty('--stick', '0px,0px');
    if (document.pointerLockElement) {
      this.unlocked = true;
      document.exitPointerLock();
    }
  }

  private press(id: string, button?: Button) {
    if (!button) return;
    if (immediate.includes(button)) {
      this.hooks.act(button as Instant | 'back');
      return;
    }
    this.buttons.set(id, button as Action);
    this.pressed.add(button as Action);
  }

  // Pointer events report a second mouse button as movement while the
  // first stays held. Let guard interrupt a held strike in either order.
  private matMouse(mask: number) {
    for (const [key, bit, action] of [['mouse0', 1, 'strike'], ['mouse2', 2, 'guard']] as const) {
      if (!(mask & bit)) this.buttons.delete(key);
      else if (!this.buttons.has(key)) this.press(key, action);
    }
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight') return;
    const k = e.code, h = this.hooks, layer = h.mode();
    if (layer === 'wait') return;
    if (e.isTrusted) h.activate();
    this.setDevice('keys');
    const active = layer === 'game' || layer === 'panel';
    if (layer === 'gallery') {
      if (['KeyV', 'KeyZ', 'KeyQ', 'KeyE'].includes(k)) {
        e.preventDefault();
        if (!e.repeat) h.act(k === 'KeyV' ? 'spin' : k === 'KeyZ' ? 'zoom' : k === 'KeyQ' ? 'galleryBack' : 'galleryNext');
        return;
      }
    }
    if (k === 'Escape' || k === 'Backspace') {
      e.preventDefault();
      if (!e.repeat) h.act('back');
      return;
    }
    if (layer !== 'game') {
      if (e.target instanceof HTMLInputElement && ['ArrowLeft', 'ArrowRight', 'Space'].includes(k)) return;
      if (k in navs || layer === 'panel' && k === 'KeyE') {
        e.preventDefault();
        if (!e.repeat || k.startsWith('Arrow')) h.nav(k === 'KeyE' ? 'confirm' : navs[k as keyof typeof navs]);
        return;
      }
      if (!active && k !== 'KeyU' && k !== 'F11' && k !== 'KeyP') return;
    }
    const button = keys[h.stage()][k] ?? common[k];
    if (button || directional.includes(k)) {
      e.preventDefault();
      if (e.repeat) return;
      this.down.add(k);
      this.press(k, button);
    }
  };

  private begin = (e: PointerEvent) => {
    const h = this.hooks, layer = h.mode();
    if (e.isTrusted) h.activate();
    this.setDevice(e.pointerType === 'touch' ? 'touch' : 'keys');
    if (layer === 'wait') return;
    const node = mark(e.target);
    if (node) {
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      node.dataset.held = String(e.pointerId);
      const b = node.dataset.hold!;
      if (b === 'stick') {
        const rect = node.getBoundingClientRect();
        Object.assign(this.stick, { id: e.pointerId, size: rect.width * 0.34,
          x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        this.move(e);
      } else this.press('touch' + e.pointerId, b as Button);
      return;
    }
    if (e.target !== this.canvas) return;
    e.preventDefault();
    if (layer === 'menu') return;
    if (layer === 'game' && h.stage() === 'mats' && e.pointerType === 'mouse') {
      this.matMouse(e.buttons);
      return;
    }
    if (layer === 'game' && e.pointerType === 'mouse' && h.stage() === 'heist' && e.button === 0) {
      if (document.pointerLockElement) {
        this.press('mouse0', 'use');
        return;
      }
      if (this.canvas.requestPointerLock && !this.locking) {
        this.locking = true;
        try {
          const request = this.canvas.requestPointerLock();
          request?.catch(() => { this.locking = false; });
        } catch { this.locking = false; }
      }
    }
    if (layer === 'gallery' && this.drag.id >= 0 && this.drag.id !== e.pointerId) {
      Object.assign(this.zoom, { id: e.pointerId, x: e.clientX, y: e.clientY });
    } else Object.assign(this.drag, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false });
    // Chrome enters the lock before updating pointerLockElement. A second
    // capture during that interval fails even if pointerLockElement is null.
    if (!this.locking && !document.pointerLockElement) this.canvas.setPointerCapture(e.pointerId);
  };

  private move = (e: PointerEvent) => {
    const { stick, drag, zoom, hooks } = this;
    if (e.pointerType === 'mouse' && hooks.stage() === 'mats' && (this.buttons.has('mouse0') || this.buttons.has('mouse2'))) {
      this.matMouse(e.buttons);
      return;
    }
    if (e.pointerId === stick.id) {
      const x = (e.clientX - stick.x) / stick.size, y = (stick.y - e.clientY) / stick.size;
      const f = 1 / Math.max(1, Math.hypot(x, y));
      stick.dx = f * x; stick.dy = f * y;
      document.documentElement.style.setProperty('--stick', stick.dx * stick.size + 'px,' + (-stick.dy * stick.size) + 'px');
      return;
    }
    const captured = !!document.pointerLockElement;
    if (!captured && drag.id !== e.pointerId && zoom.id !== e.pointerId) return;
    if (hooks.mode() === 'gallery' && zoom.id !== -1 && drag.id !== -1) {
      const a = zoom.id === e.pointerId ? zoom : drag;
      const before = Math.hypot(drag.x - zoom.x, drag.y - zoom.y);
      a.x = e.clientX; a.y = e.clientY;
      const after = Math.hypot(drag.x - zoom.x, drag.y - zoom.y);
      hooks.inspect(0, 0, (before - after) / 160);
      return;
    }
    const dx = captured ? e.movementX : e.clientX - drag.x;
    const dy = captured ? e.movementY : e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
    if (hooks.mode() === 'gallery') { hooks.inspect(dx * 0.009, dy * 0.006, 0); return; }
    const opt = hooks.options();
    const speed = e.pointerType === 'touch' ? opt.touchSpeed * 3.1 / Math.max(310, innerHeight) : opt.sensitivity * 0.0031;
    this.mouseX += dx * speed;
    this.mouseY -= dy * speed;
  };

  private release = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && this.hooks.stage() === 'mats') this.matMouse(0);
    if (e.pointerId === this.drag.id) this.drag.id = -1;
    if (e.pointerId === this.zoom.id) this.zoom.id = -1;
    if (e.pointerId === this.stick.id) {
      this.stick.id = -1; this.stick.dx = this.stick.dy = 0;
      document.documentElement.style.setProperty('--stick', '0px,0px');
    }
    const node = document.querySelector('[data-held="' + e.pointerId + '"]');
    if (node) node.removeAttribute('data-held');
    this.buttons.delete('touch' + e.pointerId);
    this.buttons.delete('mouse' + e.button);
  };

  poll(now: number, dt: number) {
    const h = this.hooks, layer = h.mode();
    const p = Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && (p.mapping === 'standard' || p.buttons.length >= 14));
    if (!p) {
      for (const i of this.previous) this.buttons.delete('pad' + i);
      this.previous.clear();
      this.gameDpad.clear();
      this.movingStick = false;
      this.lastNav = '';
      this.analog.fill(0);
      return;
    }
    for (let i = 0; i < 4; i++) this.analog[i] = dead(p.axes[i] ?? 0);
    const [x, y, rx, ry] = this.analog;
    if (this.analog.some(v => Math.abs(v) > 0.15)) this.setDevice('pad');
    const menu = layer !== 'game';
    if (layer === 'gallery' && (rx || ry || p.buttons[7]?.value || p.buttons[6]?.value)) {
      h.inspect(rx * dt * 3, ry * dt * 2, ((p.buttons[6]?.value ?? 0) - (p.buttons[7]?.value ?? 0)) * dt);
    }
    const held = (i: number) => !!(p.buttons[i]?.pressed || p.buttons[i]?.value > 0.44);
    // Opening a plan with D-pad down or signalling while running must
    // leave the highlighted choice alone. Re-arm each control on release.
    const centred = Math.max(Math.abs(x), Math.abs(y)) < 0.15;
    if (!menu) {
      this.movingStick = !centred;
      this.lastNav = '';
    } else if (centred) this.movingStick = false;
    if (menu && layer !== 'wait') {
      const direction = (i: number) => !this.gameDpad.has(i) && held(i);
      const horizontal = this.movingStick ? 0 : x, vertical = this.movingStick ? 0 : y;
      const nav = direction(13) || vertical > 0.64 ? 'down' : direction(12) && layer !== 'panel' || vertical < -0.64 ? 'up' :
        direction(14) || horizontal < -0.64 ? 'left' : direction(15) && layer !== 'panel' || horizontal > 0.64 ? 'right' : '';
      if (nav && (now > this.menuUntil || this.lastNav !== nav)) {
        this.setDevice('pad');
        this.menuUntil = now + (this.lastNav ? 175 : 360);
        h.nav(nav);
      }
      this.lastNav = nav;
      // The left stick navigates choices. Only the right stick turns the paper.
      if (layer === 'panel') this.analog[0] = this.analog[1] = 0;
    }
    for (let i = 0; i < p.buttons.length; i++) {
      if (!held(i)) {
        this.previous.delete(i);
        this.gameDpad.delete(i);
        this.buttons.delete('pad' + i);
        continue;
      }
      if (!menu && i >= 12 && i <= 15) this.gameDpad.add(i);
      if (this.previous.has(i)) continue;
      this.previous.add(i);
      if (layer === 'wait') continue;
      this.setDevice('pad');
      h.activate();
      if (menu) {
        if (i === 0) h.nav('confirm');
        else if (i === 1) h.act('back');
        else if (layer === 'gallery') {
          if (i === 4 || i === 5) h.act(i === 4 ? 'galleryBack' : 'galleryNext');
          if (i === 3) h.act('spin');
          if (i === 2) h.act('zoom');
        } else if (i === 9 || layer === 'panel' && (i === 11 || i === 12 || i === 15)) this.press('pad' + i, shared[i]);
      } else this.press('pad' + i, pad[h.stage()][i] ?? shared[i]);
    }
  }

  sample(dt: number, remaining = 1): Input {
    const { input, hooks, stick } = this;
    const options = hooks.options();
    const [mx, my, rx, ry] = this.analog;
    const down = (key: string) => Number(this.down.has(key));
    const race = hooks.stage() === 'race';
    const ax = down('ArrowRight') - down('ArrowLeft'), ay = down('ArrowUp') - down('ArrowDown');
    input.x = Math.max(-1, Math.min(1, down('KeyD') - down('KeyA') + mx + stick.dx + (race ? ax : 0)));
    input.y = Math.max(-1, Math.min(1, down('KeyW') - down('KeyS') - my + stick.dy + (race ? ay : 0)));
    const dx = this.mouseX / remaining, dy = this.mouseY / remaining;
    this.mouseX -= dx;
    this.mouseY -= dy;
    input.lookX = dx + (rx * options.padSpeed * 2.73 + (race ? down('KeyL') - down('KeyJ') : ax) * 2.14) * dt;
    input.lookY = (dy + (-ry * options.padSpeed * 1.97 + (race ? down('KeyI') - down('KeyK') : ay) * 1.43) * dt) * (options.invert ? -1 : 1);
    input.held.clear();
    input.pressed.clear();
    for (const value of this.buttons.values()) input.held.add(value);
    for (const value of this.pressed) input.pressed.add(value);
    this.pressed.clear();
    return input;
  }
}
