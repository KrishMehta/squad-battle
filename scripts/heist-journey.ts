// Execute the same controller used in browser playthroughs against the 120 Hz
// mission. Do not replace walking or document handling with test shortcuts.
import assert from 'node:assert/strict';

import { idleInput, type Setup } from '../src/contracts';
import { Mission } from '../src/heist/mission';
import { pageFor } from '../src/heist/pages';
import { type Operation } from '../src/heist/state';
import { heistPlayer, type Journey, type Pilot } from './heist-player';

type Observer = (state: Operation, command: Pilot) => void;

export function journey(setup: Setup, options: Journey, restore: string[] = [], observe?: Observer) {
  const checkpoints: string[] = [], frames: string[] = [], restarts: string[] = [];
  const start = (restored?: Operation) => new Mission({ ...setup, restored }, undefined,
    () => checkpoints.push(game.s.stage));
  let game: Mission = start();
  let ticks = 0;
  const phaseTicks = { planning: 0, scout: 0, infiltration: 0, study: 0, escape: 0, present: 0 };
  const input = idleInput();
  for (const command of heistPlayer(() => game.s, options)) {
    const { choose, frame } = command;
    assert.ok(Number.isInteger(command.ticks) && command.ticks > 0);
    if (choose) {
      const page = pageFor(game.s);
      const shown = page?.choices.find(c => c.key === choose);
      assert.ok(shown && !shown.disabled, 'Cannot choose ' + choose + ' from ' + (page?.heading ?? 'the floor') +
        ' at ' + game.s.time.toFixed(3));
      game.choose(choose);
    }
    input.held = new Set(command.held);
    input.pressed = new Set(command.pressed);
    input.x = command.x ?? 0;
    input.y = command.y ?? 0;
    input.lookX = command.dx ?? 0;
    input.lookY = command.dy ?? 0;
    assert.ok(Math.hypot(input.x, input.y) <= 1.0000001);
    for (let i = 0; i < command.ticks && game.s.won == null; i++) {
      phaseTicks[game.s.stage]++;
      game.step(1 / 120, input);
      input.pressed.clear();
      ticks++;
    }
    if (frame) frames.push(frame);
    observe?.(game.s, command);
    if (game.s.won != null) break;
    if (frame && restore.includes(frame) && !restarts.includes(frame)) {
      const copy = JSON.parse(JSON.stringify(game.save()));
      game = start(copy);
      assert.deepEqual(JSON.parse(JSON.stringify(game.s)), copy);
      restarts.push(frame);
    }
  }
  assert.ok(game.s.won != null, 'Controller stopped before judgement');
  return { s: game.s, ticks, phaseTicks, frames, checkpoints, restarts };
}
