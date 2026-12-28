// Development-only measurements. The pilot and the game share the same
// simulation clock, even during a profiled section of a faster run.
const round = n => Math.round(n * 100) / 100;
export function summarise(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const seconds = times.reduce((a, b) => a + b, 0) / 1000;
  const percentile = n => round(sorted[Math.ceil(n * sorted.length) - 1]);
  return { frames: times.length, seconds: round(seconds), fps: round(times.length / seconds),
    median: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), worst: percentile(1),
    over34ms: sorted.filter(x => x > 34).length };
}

export function profile(game, mode, draw) {
  const parts = new Map();
  let next = Infinity, last = 0, through = 0, budget = 0;
  let part;
  const gl = game.engine.renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  const size = () => [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const begin = (label, ticks) => {
    if (!label || parts.has(label) || through > ticks) return;
    part = { data: [], quality: game.prefs.quality, resolution: size() };
    parts.set(label, part);
    last = budget = 0;
    through = ticks + 120 * 5;
    next = ticks + 1;
  };
  return {
    see(ticks, state, s, room) {
      if (mode === 'all') {
        const label = s ? s.stage : state.f ? 'flight' : 'bouts';
        if (label !== [...parts.keys()].at(-1)) {
          through = 0;
          begin(label, ticks);
          through = Infinity;
        }
      } else if (mode === 'sample') {
        if (s) {
          if ((s.stage === 'escape' || s.stage === 'study') && s.player.speed > 0.8) begin(s.stage, ticks);
          else if (s.stage === 'planning') begin('table', ticks);
          else if (s.player.speed > 0.9 && ['walk', 'academic', 'dispatch', 'gallery', 'west', 'east'].includes(room?.id)) {
            begin(room.id, ticks);
          }
        } else if (state.f) {
          if ([2, 25, 52].includes(state.gate)) begin('gate-' + state.gate, ticks);
        } else if (state.phase === 'fight' && [0, 2, 3].includes(state.bout)) begin('bout-' + state.bout, ticks);
      }
    },
    get active() { return next !== Infinity; },
    due(ticks) { return ticks >= next; },
    async render(ticks) {
      // Flush any queued frames from the accelerated part of the route.
      if (!last) await new Promise(requestAnimationFrame);
      const time = await new Promise(requestAnimationFrame);
      const interval = last ? time - last : 1000 / 60;
      if (last && interval > 0) part.data.push(interval);
      last = time;
      const dt = Math.min(0.15, interval / 1000);
      const started = performance.now();
      game.controls.poll(time, dt);
      draw(dt);
      if (game.options.adaptive) game.resolution.frame(dt, started);
      part.endQuality = game.prefs.quality;
      part.endResolution = size();
      budget += dt * 120;
      const steps = Math.max(1, Math.floor(budget));
      budget = Math.max(-0.5, budget - steps);
      next = ticks >= through ? Infinity : ticks + steps;
    },
    result() {
      const all = Array.from(parts.values()).flatMap(r => r.data);
      if (!all.length) return;
      const windows = {};
      for (const [id, { data, ...rest }] of parts) {
        if (data.length) windows[id] = { ...rest, ...summarise(data) };
      }
      return { gpu, target: game.resolution.cadence.target, adaptive: game.options.adaptive, ...summarise(all), windows };
    }
  };
}

// Check actual renderer submissions. A face on the shadow layer must
// reach a light's depth map without drawing over the player's view.
export function observeHead(renderer, layer) {
  const original = renderer.renderBufferDirect;
  const draws = { Face: 0, Hair: 0 };
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (object.layers.isEnabled(layer)) {
      if (!material.isMeshDepthMaterial && !material.isMeshDistanceMaterial) {
        throw Error(object.name + ' reached the main camera on the shadow layer');
      }
      if (Object.hasOwn(draws, object.name)) draws[object.name]++;
    }
    return original.call(this, camera, scene, geometry, material, object, group);
  };
  return () => {
    renderer.renderBufferDirect = original;
    return draws;
  };
}

export function actionChecks(state, s, room, props) {
  if (state?.f) return { flight: state.gate > 0, turn: Math.abs(state.f.roll) > 0.51 };
  if (state) return { exchange: state.phase === 'fight' && state.players[0].move === 'heavy',
    grapple: state.phase === 'tie', takedown: state.phase === 'throw', submission: state.phase === 'pin' };
  const p = s.player;
  const low = p.low > 0.9;
  const cover = low && !s.page && props.some(b => b.hall === room && b.h > 1.1 &&
    ['cabinet', 'crate', 'screen', 'bookcase'].includes(b.kind) &&
    Math.abs(p.x - b.x) < b.w / 2 + 1.15 && Math.abs(p.z - b.z) < b.d / 2 + 1.15);
  return { walk: p.speed > 1.6 && p.speed < 2.6, sprint: p.speed > 3.1, crouch: low && p.speed > 0.2, cover,
    stair: room?.room === 'stairs' && p.speed > 0.5, lean: Math.abs(p.lean) > 0.36, signal: s.page === 'orders',
    document: s.page === 'inspect', map: s.page === 'map', ward: s.page === 'ward', carry: s.carrying && p.speed > 0.8,
    flame: p.flame && !s.page, signet: s.mates.some(c => c.order === 'cast' && c.focus > 0),
    door: !!s.lastDoor && !s.page && Math.abs(s.leaves[s.lastDoor].goal - s.leaves[s.lastDoor].open) > 0.1,
    pass: s.passAt != null && s.time - s.passAt > 0.42 && s.time - s.passAt < 1.87,
    speaking: !!s.line.spoken && s.line.age < s.line.hold,
    rolling: s.folding > 0, pitch: s.page === 'offer', case: s.page === 'case' };
}

// Use the campaign's action triggers on the real browser clock. Each change
// contributes up to 15 intervals after the first draw with the new camera.
export function measureSwaps(game, chamber, props) {
  const s = game.heist?.mission.s;
  const actions = new Set(), intervals = [];
  let next = 7 * 120, count = 0, remaining = 0, changed = false, lean = -1;
  function swap(ticks, action) {
    const state = JSON.stringify(game.activity.save());
    const first = game.prefs.first;
    if (game.prefs.device === 'touch') {
      // Keep the touch layout active on the synchronous simulation clock.
      // play-campaign.mjs separately taps the button through Playwright.
      game.controls.hooks.act('view');
    } else {
      for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { code: 'KeyV', bubbles: true }));
    }
    if (game.prefs.first === first || state !== JSON.stringify(game.activity.save())) {
      throw Error('Camera failed to switch cleanly at tick ' + ticks);
    }
    if (action) actions.add(action);
    next = ticks + 9 * 120;
    count++;
    changed = true;
  }
  return {
    command(ticks, state) {
      const room = s && chamber(s.player.x, s.player.z);
      const flags = actionChecks(state, s, room, props);
      const action = Object.keys(flags).find(k => flags[k] && !actions.has(k));
      if (action || ticks >= next) swap(ticks, action);
    },
    input(ticks, input, frame) {
      if (frame === 'in-office') lean = ticks;
      if (lean < 0) return;
      if (ticks - lean < 60) {
        input.held.add('left');
        if (ticks - lean === 38 && Math.abs(s.player.lean) > 0.65 && !actions.has('lean')) swap(ticks, 'lean');
      } else {
        input.held.delete('left');
        lean = -1;
      }
    },
    frame(ms) {
      if (remaining && ms > 0) {
        intervals.push(ms);
        remaining--;
      }
      if (changed) {
        remaining = 15;
        changed = false;
      }
    },
    result() { return { count, actions: [...actions], ...summarise(intervals) }; }
  };
}
