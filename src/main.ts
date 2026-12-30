import '@fontsource-variable/cinzel';
import '@fontsource-variable/crimson-pro';
import '@fontsource-variable/crimson-pro/wght-italic.css';

import { Archive, type Options } from './archive';
import { Sound } from './audio';
import { advance, complete, continuous, events, newRun, restart, rewind, type Run } from './campaign';
import { Cadence } from './cadence';
import { Cinema, type Exhibit } from './cinema';
import type { Activity, Engine, Input, Leg, Mode, Preferences, Setup } from './contracts';
import { Controls, type Hooks } from './controls';
import { createEngine, preferences, Resolution } from './engine';
import type { Heist } from './heist';
import { prepareViolet, presets } from './rider';
import { button, el, escape, icons, navigate, register, setContents } from './ui/dom';
import { Overlay } from './ui/hud';
import * as ui from './ui/screens';
import { TacticalUI } from './ui/tactics';
import './ui/base.css';
import './ui/hud.css';
import './ui/operations.css';

const delta = 1 / 120;
const screen = el('menu'), curtain = el('curtain'), world = el<HTMLCanvasElement>('world');
const frames = () => new Promise(requestAnimationFrame);
const disk = () => { try { return window.localStorage; } catch { return null; } };
const setupNotes: Record<Leg, string> = {
  race: 'Afternoon  ·  Summit flight field', mats: 'Late afternoon  ·  The sparring gym', heist: 'Nightfall  ·  Flame Section'
};
const base = preferences();
const initialLinks = new Set(document.querySelectorAll('link[rel="modulepreload"]'));

async function reloadGame() {
  // WebKit can retain a failed module request across page reloads. Refresh
  // just the lazy chunks that this session attempted before recreating it.
  const chunks = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')]
    .filter(link => !initialLinks.has(link) && link.href.startsWith(location.origin + '/assets/squad-battle/build/'));
  if (chunks.length) {
    const retry = screen.querySelector<HTMLButtonElement>('button[data-key="reload"]');
    if (retry) {
      retry.disabled = true;
      retry.textContent = 'Reconnecting…';
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    await Promise.allSettled(chunks.map(async link => {
      const response = await fetch(link.href, { cache: 'reload', signal: controller.signal });
      await response.arrayBuffer();
    }));
    clearTimeout(timer);
  }
  location.reload();
}

class Competition {
  readonly archive = new Archive(base, disk());
  readonly options = this.archive.book.options;
  readonly sound = new Sound(this.options);
  readonly hud = new Overlay();
  readonly tactical = new TacticalUI(key => this.decide(key));
  readonly controls: Controls;
  readonly prefs: Preferences = base;
  readonly selection: ui.Selection = { rider: 0, exhibit: 'rider', close: false, artwork: false, leg: 'race',
    pending: 'story', help: 'race', tab: 'Display' };
  engine!: Engine;
  resolution!: Resolution;
  cinema!: Cinema;
  page: ui.Screen = 'loading';
  activity?: Activity;
  run?: Run;
  private previous: ui.Screen[] = [];
  private look = { x: 0, y: 0, z: 0 };
  private framesAt = 0;
  private budget = 0;
  private sinceSave = 0;
  private panel = '';
  private toast = 0;
  private finish = 0;
  private best = false;
  private pendingCheckpoint?: 'quiet' | 'announce';
  private loading = false;
  private scene: 'title' | 'gallery' | 'activity' | 'departure' = 'title';

  constructor() {
    this.controls = new Controls(world, {
      stage: () => this.run?.leg ?? 'race', options: () => this.options,
      activate: () => this.sound.unlock(),
      mode: () => this.page === 'active' ? (this.panel ? 'panel' : 'game') :
        this.page === 'gallery' ? 'gallery' : this.page === 'loading' ? 'wait' : 'menu',
      input: d => {
        this.prefs.device = d;
        document.body.dataset.input = d;
        if (this.page === 'help' || this.page === 'gallery') this.paint();
      },
      inspect: (x, y, z) => {
        this.look.x += x;
        this.look.y = Math.min(1, Math.max(-0.65, this.look.y + y));
        this.look.z = Math.min(1, Math.max(-1, this.look.z + z));
      },
      act: k => this.instant(k), nav: k => navigate(this.page === 'active' ? this.tactical.root : screen, k)
    });
    register(screen, key => this.act(key));
    screen.addEventListener('input', e => {
      const target = e.target as HTMLInputElement;
      const key = target.dataset.option as keyof Options;
      if (!key) return;
      Object.assign(this.options, { [key]: Number(target.value) });
      target.nextElementSibling!.textContent = ui.valueText(key, Number(target.value));
      this.configure();
      if (key === 'nightLift') this.resizePaused();
    });
    window.addEventListener('resize', () => { this.resolution?.resize(); this.resizePaused(); });
    window.addEventListener('blur', () => { if (this.page === 'active') this.pause(); });
    window.addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.page === 'active') this.pause();
      this.framesAt = performance.now();
    });
    world.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.save();
      this.error(new Error('The graphics context was interrupted. Reload to continue from local progress.'));
    });
    document.body.dataset.input = this.controls.source;
    this.prefs.device = this.controls.source;
    this.configure(false);
  }

  private resizePaused() {
    if (this.page === 'active' || this.page === 'loading' || this.page === 'error') return;
    if (this.scene === 'activity') this.activity?.render(0);
  }

  configure(persist = true, changeResolution = false) {
    const o = this.options, prefs = this.prefs;
    for (const key of ['bob', 'fov', 'shake', 'blur', 'reduced', 'horizon', 'distance', 'shoulder', 'recenter',
      'invert', 'immersive', 'tutorials', 'simpleMats', 'nightLift'] as const) Object.assign(prefs, { [key]: o[key] });
    this.activity?.setSparring?.(prefs.simpleMats);
    if (this.run) prefs.first = o.views[this.run.leg];
    document.body.classList.toggle('reduced', prefs.reduced);
    if (!this.engine) prefs.quality = o.quality;
    else {
      this.engine.grade.motionBlur = this.scene === 'activity' && !o.reduced ? o.blur : 0;
      if (changeResolution) this.resolution.configure(o.quality);
    }
    this.sound.set(o);
    if (persist) this.archive.write();
  }

  async init() {
    try {
      this.loadingPage('Squad Battle', 'Basgiath War College');
      const cadence = new Cadence();
      cadence.probe();
      // Start the faces alongside the art transfer. If a font is missing,
      // the interface can still load in its system serif fallback.
      void Promise.allSettled([document.fonts.load('600 24px "Cinzel Variable"'),
        document.fonts.load('400 22px "Crimson Pro Variable"')]);
      this.engine = await createEngine(world, this.prefs, this.progress);
      this.engine.cue = this.sound.cue;
      this.engine.checkpoint = (announce = true) => { this.pendingCheckpoint = announce ? 'announce' : 'quiet'; };
      this.cinema = new Cinema(this.engine);
      this.resolution = new Resolution(this.engine, cadence);
      await this.cinema.title();
      prepareViolet();
      this.cinema.render(1 / 60);
      this.progress(1);
      this.show('title');
      if (this.archive.failed) this.notice('Local storage is unavailable. Progress will last for this session.');
    } catch (e) { this.error(e); }
    requestAnimationFrame(this.frame);
  }

  private loadingPage(title: string, tag: string) {
    this.page = 'loading';
    this.controls.clear();
    this.hud.clear();
    this.tactical.hide();
    screen.hidden = true;
    curtain.hidden = false;
    curtain.innerHTML = '<div class="loading"><div class="seal">' + icons.mark +
      '</div><span class="eyebrow">' + escape(tag) + '</span><h2>' + escape(title) +
      '</h2><div role="progressbar" aria-label="Loading" id="load"><i></i></div></div>';
    this.progress(0.07);
  }

  private progress = (progress: number) => {
    const bar = el('load');
    if (!bar) return;
    bar.style.setProperty('--progress', String(progress));
    bar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  };

  error(err: unknown) {
    console.error(err);
    this.page = 'error';
    this.hud.clear();
    this.tactical.hide();
    this.controls.clear();
    this.sound.pause(true);
    curtain.hidden = screen.hidden = false;
    curtain.innerHTML = '';
    screen.className = 'error';
    const graphics = !world.getContext('webgl2');
    screen.innerHTML = '<div class="pane"><span class="eyebrow">Squad Battle</span><h2>' +
      (graphics ? 'WebGL 2 required' : 'The scene was interrupted') + '</h2><p>' +
      (graphics ? 'Enable hardware acceleration or open the game in a browser with WebGL 2.' :
        'Check the connection and reload the game. Local saves stay on this device.') + '</p>' +
      button('reload', 'Reload') + '</div>';
  }

  notice(message: string, time = 2.4) {
    el('notice').textContent = message;
    el('notice').classList.add('on');
    this.toast = time;
  }

  get heist() {
    return this.run?.leg === 'heist' ? this.activity as Heist | undefined : undefined;
  }

  private show(page: ui.Screen, push = false) {
    if (push) this.previous.push(this.page);
    if (page === 'title' || page === 'active' || page === 'result') this.previous = [];
    this.controls.clear();
    this.hud.clear();
    this.tactical.hide();
    this.panel = '';
    this.page = page;
    this.budget = this.sinceSave = 0;
    this.framesAt = performance.now();
    this.toast = 0;
    el('notice').classList.remove('on');
    curtain.hidden = true;
    screen.hidden = page === 'active';
    screen.replaceChildren();
    this.sound.pause(this.scene === 'activity' && page !== 'active' && page !== 'result');
    if (page === 'active') this.drawGame();
    else this.paint();
  }

  private paint() {
    const c = this.selection, a = this.archive, r = this.run, d = this.prefs.device;
    const result = r?.events[r.leg];
    let layout = '';
    switch (this.page) {
      case 'title': layout = ui.title(a); break;
      case 'slots': layout = ui.slots(a); break;
      case 'new': layout = ui.confirmRun(c.pending); break;
      case 'challenges': layout = ui.challenges(a); break;
      case 'records': layout = ui.recordScreen(a); break;
      case 'practice': layout = ui.practice(c); break;
      case 'gallery': layout = ui.gallery(c, d); break;
      case 'settings': layout = ui.settings(this.options, c, this.prefs.quality !== this.options.quality); break;
      case 'credits': layout = ui.acknowledgements(); break;
      case 'help': layout = ui.controls(c, d, this.options.simpleMats); break;
      case 'pause': layout = ui.pause(r!, a.failed, a.limited, this.options.simpleMats); break;
      case 'earlier': layout = ui.earlier(r!); break;
      case 'result': layout = ui.results(r!, result!, this.best); break;
      case 'departure': layout = button('skip', 'Skip', '', 'skip-film'); break;
      case 'board': {
        const progress = r?.leg === 'mats' && !result && this.activity ?
          this.activity.save() as { bout: number; results: { winner: number }[] } : undefined;
        layout = ui.standings(r!, progress ? { bout: progress.bout, wins: progress.results.filter(k => !k.winner).length } : undefined);
        break;
      }
      default: return;
    }
    screen.className = this.page + (this.scene === 'activity' ? ' in-game' : '');
    setContents(screen, layout);
  }

  private save(force = false) {
    const { activity, run, archive } = this;
    if (!activity || !run || activity.result || this.page === 'loading' || run.events[run.leg]) return;
    const saved = activity.save();
    archive.put(run, saved, force);
    this.sinceSave = 0;
  }

  pause() {
    if (this.page !== 'active') return;
    this.save();
    this.show('pause');
  }

  private async launch(run: Run): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.sound.pause(true);
    const { leg, rider, mode, difficulty, seed } = run;
    const entry = run.events[leg];
    this.loadingPage(events[leg], setupNotes[leg]);
    this.archive.put(run);
    await frames();
    try {
      this.activity?.dispose();
      this.activity = undefined;
      this.cinema.leave();
      this.run = run;
      this.best = false;
      this.selection.help = leg;
      this.scene = 'activity';
      this.configure(false, true);
      this.pendingCheckpoint = undefined;
      if (entry && !run.finished && leg === 'mats') {
        advance(run);
        this.loading = false;
        return await this.launch(run);
      }
      if (entry) {
        this.scene = leg === 'heist' && entry.won && continuous(run) ? 'departure' : 'title';
        if (this.scene === 'departure') await this.cinema.departure(0);
        else await this.cinema.title();
        this.finish = 10;
        this.show('result');
        return;
      }
      const setup: Setup = { mode, rider, seed, difficulty, restored: run.resume };
      this.progress(0.21);
      if (leg === 'race') {
        const { createRace } = await import('./race');
        this.progress(0.38);
        this.activity = await createRace(this.engine, setup);
      } else if (leg === 'mats') {
        const { createMats } = await import('./mats');
        this.progress(0.45);
        this.activity = await createMats(this.engine, setup);
      } else {
        const { createHeist } = await import('./heist');
        this.activity = await createHeist(this.engine, setup, progress => this.progress(0.21 + progress * 0.73));
      }
      this.progress(0.98);
      this.activity.render(1 / 60);
      this.progress(1);
      await frames();
      this.show('active');
      this.save(!run.checkpoint);
      if (document.hidden) this.pause();
    } catch (err) { this.error(err); }
    finally { this.loading = false; }
  }

  private async endStage() {
    const r = this.run!, outcome = this.activity!.result!;
    complete(r, outcome);
    this.best = this.archive.record(r, outcome);
    if (r.leg === 'mats' && continuous(r)) {
      advance(r);
      await this.launch(r);
    } else if (r.leg === 'heist' && outcome.won && continuous(r)) {
      this.loadingPage('The morning flight', 'Second Squad  /  First place');
      this.activity?.dispose();
      this.activity = undefined;
      this.scene = 'departure';
      this.configure(false, true);
      this.finish = 0;
      await this.cinema.departure(0);
      this.sound.cue('victory');
      this.show('departure');
    } else {
      this.show('result');
      this.sound.cue(outcome.won ? 'victory' : 'loss');
    }
  }

  private async home() {
    if (this.page === 'loading') return;
    this.save();
    this.activity?.dispose();
    this.activity = undefined;
    this.run = undefined;
    this.scene = 'title';
    this.loadingPage('Squad Battle', 'Basgiath War College');
    this.configure(false, true);
    this.cinema.leave();
    await this.cinema.title();
    this.show('title');
  }

  private async exhibit() {
    const { rider, exhibit, close } = this.selection;
    this.look = { x: 0, y: 0, z: 0 };
    this.scene = 'gallery';
    this.paint();
    await this.cinema.inspect(rider, exhibit, close);
  }

  private start(mode: Mode, replace = false) {
    const c = this.selection;
    const old = this.archive.book.slots[mode];
    if (old && !old.finished && !replace) {
      c.pending = mode;
      this.show('new', true);
      return;
    }
    const leg = mode === 'practice' ? c.leg : mode === 'trial' ? 'heist' : 'race';
    const seed = Math.floor(Math.random() * 100000);
    void this.launch(newRun(mode, leg, c.rider, this.options.difficulty, seed));
  }

  private cycle(field: string) {
    const o = this.options;
    if (field === 'difficulty') o.difficulty = o.difficulty === 'standard' ? 'expert' : o.difficulty === 'expert' ? 'guided' : 'standard';
    else if (field === 'quality') o.quality = (o.quality + 1) % 4;
    else if (field === 'shoulder') o.shoulder *= -1;
    else if (typeof o[field as keyof Options] === 'boolean') Object.assign(o, { [field]: !o[field as keyof Options] });
    this.configure();
    if (field === 'adaptive' && this.resolution.resetAdaptive()) this.resizePaused();
    if (this.page === 'settings' || this.page === 'pause' && field === 'simpleMats') this.paint();
  }

  private view(leg: Leg) {
    const first = this.options.views[leg] = !this.options.views[leg];
    if (this.run?.leg === leg) this.prefs.first = first;
    this.archive.write();
    if (this.page === 'settings') this.paint();
    else if (!this.prefs.immersive) this.notice(first ? 'First person' : 'Third person', 1.15);
  }

  private async applyGraphics() {
    // Switching lighting can require a new shader for every visible
    // material. Prepare just the chosen preset while play is paused.
    const { options, prefs, engine } = this;
    const previous = prefs.quality;
    const lighting = (previous >= 2) !== (options.quality >= 2);
    this.loadingPage('Preparing graphics', 'Display settings');
    await frames();
    this.progress(0.26);
    await frames();
    if (this.page !== 'loading') return;
    this.resolution.configure(options.quality);
    const current = this.activity;
    if (current?.refreshQuality) {
      this.activity = await current.refreshQuality(previous, p => this.progress(0.3 + p * 0.48));
      if (this.page !== 'loading') return;
    }
    const { activity } = this;
    // A rebuilt heist has already prepared every room and the new cast.
    const rebuilt = this.heist && activity !== current;
    if (lighting && !rebuilt) {
      this.progress(0.8);
      await engine.grade.prepare(activity?.scene ?? engine.stage.scene, activity?.camera ?? this.cinema.camera, prefs.quality);
    }
    if (this.page !== 'loading') return;
    this.progress(0.9);
    if (activity) activity.render(0);
    else this.cinema.render(0);
    this.progress(1);
    await frames();
    if (this.page === 'loading') this.show(this.previous.pop() ?? 'title');
  }

  private back() {
    if (this.page === 'settings' && this.options.quality !== this.prefs.quality) {
      return void this.applyGraphics().catch(e => this.error(e));
    }
    if (this.page === 'gallery') return void this.home().catch(e => this.error(e));
    if (this.page === 'departure') return this.show('result');
    if (this.page === 'pause') return this.show('active');
    if (this.page === 'result') return void this.home().catch(e => this.error(e));
    if (this.page === 'active') {
      if (this.panel) this.decide('back'); else this.pause();
      return;
    }
    if (this.page !== 'error' && this.page !== 'loading' && this.page !== 'title') this.show(this.previous.pop() ?? 'title');
  }

  private instant(key: Parameters<Hooks['act']>[0]): void {
    switch (key) {
      case 'back': return this.back();
      case 'pause':
        if (this.page === 'active') this.pause();
        else if (this.page === 'pause') this.show('active');
        else if (this.page === 'departure') this.show('result');
        return;
      case 'view': if (this.page === 'active') this.view(this.run!.leg); return;
      case 'shoulder': this.cycle('shoulder'); return;
      case 'board':
        if (this.page === 'active') { this.pause(); this.show('board', true); }
        return;
      case 'full':
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() =>
          this.notice('Full screen is unavailable in this browser.'));
        else this.notice('Turn your phone sideways to use the full view.');
        return;
      case 'galleryNext': return this.act('next');
      case 'galleryBack': return this.act('prev');
      case 'audio':
        this.cycle('muted');
        if (!this.options.muted) this.sound.unlock();
        if (this.page === 'title') this.paint();
        else this.notice(this.options.muted ? 'Sound off' : 'Sound on');
        break;
      case 'spin': case 'zoom': return this.act(key);
    }
  }

  act(key: string): void {
    const c = this.selection;
    const [action, value] = key.split('/');
    if (key === 'reload') return void reloadGame();
    if (this.page === 'loading' || this.page === 'active') return;
    this.sound.cue(action === 'back' ? 'back' : 'click');
    switch (action) {
      case 'back': return this.back();
      case 'begin': return this.start('story');
      case 'start': return this.start(value as Mode);
      case 'replace': return this.start(c.pending, true);
      case 'load': return void this.launch(this.archive.book.slots[value as Mode]!);
      case 'resume': return this.show('active');
      case 'skip': return this.show('result');
      case 'home': return void this.home().catch(e => this.error(e));
      case 'advance':
        if (this.run && advance(this.run)) void this.launch(this.run);
        return;
      case 'earlier':
        if (this.run?.earlier?.length) this.show('earlier', true);
        return;
      case 'rewind':
        if (this.page === 'earlier' && this.run && rewind(this.run, Number(value))) void this.launch(this.run);
        return;
      case 'checkpoint': case 'restart':
        if (this.run) { restart(this.run, action === 'checkpoint'); void this.launch(this.run); }
        return;
      case 'guide': c.help = value as Leg; break;
      case 'tab': c.tab = value as ui.Selection['tab']; break;
      case 'event': c.leg = value as Leg; break;
      case 'option': return this.cycle(value);
      case 'full': case 'audio': return this.instant(action);
      case 'view': return this.view(value as Leg);
      case 'gallery':
        c.artwork = false;
        c.close = false;
        c.exhibit = 'rider';
        this.show('gallery', true);
        return void this.exhibit().catch(e => this.error(e));
      case 'exhibit':
        c.artwork = value === 'artwork';
        c.exhibit = c.artwork ? 'rider' : value as Exhibit;
        c.close = false;
        return void this.exhibit().catch(e => this.error(e));
      case 'spin':
        return this.act('exhibit/' + (c.artwork ? 'rider' : c.exhibit === 'rider' ? 'dragon' :
          c.exhibit === 'dragon' && c.rider === 0 ? 'companion' : 'rider'));
      case 'zoom':
        c.artwork = false;
        c.close = !c.close;
        return void this.exhibit().catch(e => this.error(e));
      case 'prev': case 'next': case 'pick':
        c.rider = action === 'pick' ? Number(value) : (c.rider + (key === 'prev' ? -1 : 1) + presets.length) % presets.length;
        if (c.rider !== 0 && c.exhibit === 'companion') c.exhibit = 'dragon';
        if (this.page === 'gallery') return void this.exhibit().catch(e => this.error(e));
        break;
      case 'slots': case 'challenges': case 'help': case 'practice': case 'records': case 'credits': case 'board': case 'settings':
        return this.show(action, true);
    }
    this.paint();
  }

  decide(key: string) {
    const heist = this.heist;
    if (this.page !== 'active' || !heist) return;
    const s = heist.mission.s;
    const page = s.page;
    this.sound.cue(key === 'back' ? 'back' : 'click');
    heist.choose(key);
    if (s.page !== page) this.controls.clear();
    this.drawGame();
  }

  private drawGame() {
    const { activity, run, heist } = this;
    if (!activity || !run) return;
    const panel = heist?.mission.s.page ?? '';
    if (panel !== this.panel) {
      this.controls.clear();
      this.panel = panel;
    }
    this.hud.draw(run.leg, this.prefs, activity.hud(), activity.camera, panel);
    if (heist) this.tactical.draw(heist, this.prefs, this.options.read);
  }

  step(input: Input) {
    if (!this.activity || this.page !== 'active') return;
    this.activity.step(delta, input);
    this.sinceSave += delta;
    if (this.pendingCheckpoint && !this.activity.result) {
      this.save(true);
      if (this.pendingCheckpoint === 'announce' && !this.archive.failed) {
        this.sound.cue('checkpoint');
        if (!this.prefs.immersive) this.notice('Checkpoint saved', 1.4);
      }
      this.pendingCheckpoint = undefined;
    } else if (this.sinceSave > 9.5) this.save();
  }

  draw(dt: number) {
    const a = this.activity;
    if (this.page === 'active' && a) {
      this.resolution.beforeDraw();
      a.render(dt);
      this.sound.update(dt, a.camera, a.audio());
      this.drawGame();
      if (a.result) void this.endStage().catch(e => this.error(e));
    } else if (this.scene === 'activity') {
      if (this.page === 'result' && a) this.sound.update(dt, a.camera, { scene: a.result?.won ? 'victory' : 'loss' });
    } else {
      this.cinema.render(dt, this.look);
      const leaving = this.scene === 'departure';
      this.sound.update(dt, this.cinema.camera, { scene: leaving ? 'victory' : 'title' });
      if (this.page === 'departure') {
        this.finish += dt;
        if (this.finish >= 4.45 && this.finish - dt < 4.45) this.sound.cue('call');
        if (this.finish > 10.5) this.show('result');
      }
    }
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    if (this.page === 'loading' || this.page === 'error' || document.hidden) return;
    const started = performance.now();
    const dt = Math.max(0, Math.min((now - this.framesAt) / 1000, 0.15));
    this.framesAt = now;
    if (this.toast > 0) {
      this.toast -= dt;
      if (this.toast <= 0) el('notice').classList.remove('on');
    }
    try {
      this.controls.poll(now, dt);
      if (this.page === 'active' && this.activity) {
        this.budget += dt;
        for (let n = Math.floor(this.budget / delta); n > 0 && !this.activity.result; n--) {
          this.step(this.controls.sample(delta, n));
          this.budget -= delta;
        }
      }
      this.draw(dt);
      if (this.options.adaptive && this.page === 'active') this.resolution.frame(dt, started);
    } catch (e) { this.error(e); }
  };
}

export const game = new Competition();
// A failed release stylesheet leaves the static reload prompt in place.
if (getComputedStyle(document.documentElement).getPropertyValue('--shade')) void game.init();
