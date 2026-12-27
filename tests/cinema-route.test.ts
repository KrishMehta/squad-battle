import assert from 'node:assert/strict';
import { test } from 'node:test';

import { companionView, crossingView, departureEscort, departureView, escort, period, titleView } from '../src/cinema/route';
import { wrap, type Point } from '../src/sim/course';

const delta = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const routes = [crossingView, companionView, ...[0, 1, 2].map(i => (t: number) => escort(t, i))];

test('The title camera and all five dragons loop without a position, heading or velocity cut', () => {
  const step = 0.001;
  for (const route of [titleView, ...routes]) {
    const a = route(0), b = route(period);
    assert.ok(delta(a, b) < 1e-8);
    assert.ok(Math.abs(wrap(a.yaw - b.yaw)) < 1e-8);
    for (const k of ['x', 'y', 'z', 'pitch'] as const) {
      const before = (b[k] - route(period - step)[k]) / step;
      const after = (route(step)[k] - a[k]) / step;
      assert.ok(Math.abs(before - after) < 0.01);
    }
  }
});

test('The formation keeps clear of the title camera and each dragon faces its own flight path', () => {
  const step = 0.025;
  for (let t = 0; t < period; t += step) {
    const camera = titleView(t);
    const formation = routes.map(route => route(t));
    assert.ok(delta(camera, titleView(t + step)) / step < 20);
    for (const [i, p] of formation.entries()) {
      assert.ok(delta(camera, p) > 13);
      for (const other of formation.slice(i + 1)) assert.ok(delta(p, other) > 24);
      const from = routes[i](t - step), to = routes[i](t + step);
      const direction = Math.atan2(to.x - from.x, from.z - to.z);
      assert.ok(Math.abs(wrap(p.yaw - direction)) < 0.1);
    }
  }
});

test('The summit reveal settles on its last frame while the two escorts continue to circle', () => {
  assert.deepEqual(departureView(-1), departureView(0));
  assert.deepEqual(departureView(600), departureView(57));
  assert.ok(delta(departureView(56.99), departureView(57)) < 0.0001);
  for (let t = 0; t < 60; t += 0.05) {
    const camera = departureView(t);
    assert.ok(camera.y > 8);
    assert.ok(delta(camera, { x: camera.tx, y: camera.ty, z: camera.tz }) > 10);
    assert.ok(delta(departureEscort(t, 1), departureEscort(t, 2)) > 55);
  }
});
