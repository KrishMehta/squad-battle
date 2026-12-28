import assert from 'node:assert/strict';
import test from 'node:test';

import { lineOfSupply } from '../src/heist/investigation';
import { inkBounds, traceRoad, type Pen } from '../src/heist/paper';

function marks(trace: number[]) {
  const paths: number[][] = [];
  const pen = {
    save() {}, restore() {}, beginPath() {}, stroke() {},
    moveTo(x: number, y: number) { paths.push([x, y]); },
    bezierCurveTo(...points: number[]) { paths.push(points); },
    arc(x: number, y: number, r: number) { paths.push([x - r, y - r, x + r, y + r]); }
  };
  traceRoad(pen as Pen, trace);
  return paths;
}

test('Each supply road update covers all new rings and bends after any valid trace', () => {
  for (let n = 1; n <= lineOfSupply.length; n++) {
    const trace = lineOfSupply.slice(0, n);
    for (let from = 0; from < n; from++) {
      const old = marks(trace.slice(0, from));
      const paths = marks(trace);
      assert.deepEqual(paths.slice(0, old.length), old);
      const next = paths.slice(old.length);
      const { left, top, width, height } = inkBounds(trace, from);
      assert.ok(left >= 0 && left + width <= 2048 && top >= 0 && top + height <= 1280);
      // A cubic stays in the convex hull of its control points. Allow for
      // half the stroke width and one pixel of antialiasing on both sides.
      for (const path of next) {
        for (let i = 0; i < path.length; i += 2) {
          assert.ok(path[i] - 4 >= left && path[i] + 4 <= left + width);
          assert.ok(path[i + 1] - 4 >= top && path[i + 1] + 4 <= top + height);
        }
      }
    }
  }
});
