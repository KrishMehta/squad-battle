import { clamp, PI, TAU } from '../sim/course';
import type { Ground } from '../sim/land';

// The flight field ends inside the 970 m radius where the six alpine meshes
// begin. This race crosses that seam several times. Read the same elevation
// samples as the renderer so changing detail never changes flight physics.
const rows = 129, cols = 257;

export class RaceTerrain {
  constructor(readonly valley: Ground, readonly alpine: Int16Array) {
    if (alpine.length !== 6 * rows * cols) throw Error('Missing mountain elevations');
  }

  private ridge(x: number, z: number, r: number) {
    const sector = ((Math.atan2(x, -z) + PI / 9 + TAU) % TAU) * 3 / PI;
    const part = Math.min(5, Math.floor(sector));
    const u = (sector - part) * (cols - 1);
    const v = clamp((r - 970) / 2130) * (rows - 1);
    // Use the same two triangles and the coarser tier as a second envelope.
    let height = -Infinity;
    for (let stride = 1; stride <= 2; stride++) {
      const i = Math.min(cols - 1 - stride, Math.floor(u / stride) * stride);
      const j = Math.min(rows - 1 - stride, Math.floor(v / stride) * stride);
      const s = (u - i) / stride, t = (v - j) / stride;
      const k = (part * rows + j) * cols + i;
      const h = this.alpine;
      const a = h[k], b = h[k + stride], c = h[k + stride * cols], d = h[k + stride * (cols + 1)];
      const y = s + t <= 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t);
      height = Math.max(height, y / 16);
    }
    return height;
  }

  top(x: number, z: number, extra = 0) {
    const r = Math.hypot(x, z);
    const basin = Math.max(Math.abs(x), Math.abs(z)) <= 1370 ? this.valley.top(x, z, extra) : -Infinity;
    return r < 970 ? basin : Math.max(basin, this.ridge(x, z, r));
  }
}
