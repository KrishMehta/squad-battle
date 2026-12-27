import { clamp, PI, TAU } from '../sim/course';
import { translate, type Ground } from '../sim/land';
import { legs } from './route';

// The flight field ends inside the 970 m radius where the six alpine meshes
// begin. This race crosses that seam several times. Read the same elevation
// samples as the renderer so changing detail never changes flight physics.
const rows = 129, cols = 257;

export const span = { x: 285, y: -18, z: 218, radius: 42, depth: 5 };
export const towers = [
  ...[2, -7, -10, 20, -28, 28, -29, 30, -32, 40, -50, 55, 61, 63, -65, 69].map(i => {
    const p = legs[Math.abs(i)].outside;
    const at = translate(p, p.yaw, 0, Math.sign(i) * (p.width + 16), 13);
    return { ...at, radius: 8.5 };
  }),
  ...[-1, 1].map(i => ({ x: span.x + i * 47, y: 6, z: span.z, radius: 10 }))
];

export function soffit(x: number) {
  const u = clamp(Math.abs(x - span.x) / span.radius);
  return span.y - 43 + 34 * Math.sqrt(1 - u * u);
}

export function bridgeHit(x: number, y: number, z: number, pad: number) {
  return Math.abs(z - span.z) < span.depth + pad && Math.abs(x - span.x) < span.radius + pad &&
    y + pad > soffit(x) && y - pad < span.y + 2;
}

function foundation(tower: typeof towers[number], land: RaceTerrain) {
  const { x, y, z, radius } = tower;
  const level = land.earth(x, z);
  const height = y - level;
  const ledge = Math.min(y - 30, level + Math.max(3, height * 0.77 - 25));
  const lip = radius * 1.13;
  const foot = lip + 0.17 * height + 2;
  let base = level;
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    base = Math.min(base, land.earth(x + Math.cos(a) * foot, z + Math.sin(a) * foot));
  }
  return { ...tower, base: base - 15, ledge, lip, foot };
}

export class RaceTerrain {
  readonly foundations: ReturnType<typeof foundation>[];

  constructor(readonly valley: Ground, readonly alpine: Int16Array) {
    if (alpine.length !== 6 * rows * cols) throw Error('Missing mountain elevations');
    this.foundations = towers.map(tower => foundation(tower, this));
  }

  private ridge(x: number, z: number, r: number, low = false) {
    const sector = ((Math.atan2(x, -z) + PI / 9 + TAU) % TAU) * 3 / PI;
    const part = Math.min(5, Math.floor(sector));
    const u = (sector - part) * (cols - 1);
    const v = clamp((r - 970) / 2130) * (rows - 1);
    // Use the same two triangles and the coarser tier as a second envelope.
    let height = low ? Infinity : -Infinity;
    for (let stride = 1; stride <= 2; stride++) {
      const i = Math.min(cols - 1 - stride, Math.floor(u / stride) * stride);
      const j = Math.min(rows - 1 - stride, Math.floor(v / stride) * stride);
      const s = (u - i) / stride, t = (v - j) / stride;
      const k = (part * rows + j) * cols + i;
      const h = this.alpine;
      const a = h[k], b = h[k + stride], c = h[k + stride * cols], d = h[k + stride * (cols + 1)];
      const y = s + t <= 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t);
      height = low ? Math.min(height, y / 16) : Math.max(height, y / 16);
    }
    return height;
  }

  root(x: number, z: number) {
    // A fir may stand on either resolution after an adaptive quality
    // switch. Plant it in the lower of the two surfaces, on stable soil.
    const r = Math.hypot(x, z);
    if (r < 970 || r > 3100) return;
    const low = this.ridge(x, z, r, true);
    if (low < -187 || low > 255 || this.ridge(x, z, r) - low > 2.1) return;
    if (Math.max(Math.abs(x), Math.abs(z)) < 1370 && this.valley.base(x, z) > low - 2) return;
    return low;
  }

  earth(x: number, z: number, extra = 0) {
    const r = Math.hypot(x, z);
    const basin = Math.max(Math.abs(x), Math.abs(z)) <= 1370 ? this.valley.top(x, z, extra) : -Infinity;
    return r < 970 ? basin : Math.max(basin, this.ridge(x, z, r));
  }

  top(x: number, z: number, extra = 0) {
    let height = this.earth(x, z, extra);
    for (const tower of this.foundations) {
      if (Math.abs(x - tower.x) > tower.foot + extra) continue;
      const d = Math.hypot(x - tower.x, z - tower.z) - extra;
      if (d < tower.radius) height = Math.max(height, tower.y);
      else if (d < tower.foot) {
        const slope = clamp((d - tower.lip) / (tower.foot - tower.lip));
        height = Math.max(height, tower.ledge + slope * (tower.base - tower.ledge));
      }
    }
    return height;
  }
}
