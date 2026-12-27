import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import type { Options } from '../src/archive';
import { Controls } from '../src/controls';

function controller(t: TestContext) {
  let layer: 'game' | 'panel' = 'game';
  let buttons: number[] | null = null;
  let axes: number[] = [];
  const navigation: string[] = [];
  const surface = new EventTarget();
  const getGamepads = () => buttons && [{
    mapping: 'standard', connected: true, axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons!.includes(i) }))
  }];
  Object.assign(globalThis, {
    window: surface, document: surface, matchMedia: () => ({ matches: true })
  });
  Object.assign(navigator, { getGamepads });
  t.after(() => {
    for (const key of ['window', 'document', 'matchMedia']) Reflect.deleteProperty(globalThis, key);
    Reflect.deleteProperty(navigator, 'getGamepads');
  });

  const controls = new Controls({} as HTMLCanvasElement, {
    mode: () => layer, stage: () => 'heist', options: () => ({ padSpeed: 1 } as Options),
    nav: key => navigation.push(key), act() {}, inspect() {}, activate() {}, input() {}
  });
  let now = 0;
  function frame(held: number[] | null, sticks: number[] = [], ms = 17) {
    buttons = held;
    axes = sticks;
    now += ms;
    controls.poll(now, ms / 1000);
    return controls.sample(1 / 120);
  }
  return { controls, frame, navigation, open() { layer = 'panel'; } };
}

test('A held plan button does not navigate until released and pressed again', t => {
  const { frame, navigation, open } = controller(t);
  assert.ok(frame([13]).pressed.has('plan'));
  open();
  frame([13], [], 1000);
  assert.deepEqual(navigation, []);
  frame([]);
  frame([13]);
  frame([13], [], 400);
  assert.deepEqual(navigation, ['down', 'down']);
});

test('Starting an order while running does not move focus or prevent deliberate navigation', t => {
  const { frame, navigation, open } = controller(t);
  assert.ok(frame([3], [0, -1]).pressed.has('signal'));
  open();
  frame([], [0, -1]);
  assert.deepEqual(navigation, []);
  frame([13], [0, -1]);
  frame([]);
  frame([], [0, -1]);
  assert.deepEqual(navigation, ['down', 'up']);
});

test('Disconnect clears small stick movements even if touch is still the active input', t => {
  const { controls, frame } = controller(t);
  const drift = frame([], [0.28, 0, 0.27, 0]);
  assert.equal(controls.source, 'touch');
  assert.ok(drift.x > 0 && drift.lookX > 0);
  const stopped = frame(null);
  assert.equal(stopped.x, 0);
  assert.equal(stopped.lookX, 0);
});
