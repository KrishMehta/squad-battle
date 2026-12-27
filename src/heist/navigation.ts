import { chamber, chambers, doors, openings, spot, type Chamber, type PlanPoint } from './plan';
import { againstDoor, distance, openFloor, type Leaves } from './space';

// Half-metre sampling retains both sides of a partly opened door. The grid
// stores the footprint of a moving person, including clearance for arms.
const width = 249, depth = 485, length = width * depth;
const at = (x: number, z: number) => Math.round((z + 130) * 2) * width + Math.round((x + 62) * 2);
const px = (cell: number) => (cell % width) / 2 - 62;
const pz = (cell: number) => Math.floor(cell / width) / 2 - 130;
const cost = (a: number, b: number) => {
  const x = Math.abs(px(a) - px(b)), z = Math.abs(pz(a) - pz(b));
  return 2 * Math.max(x, z) + 0.828427 * Math.min(x, z);
};
const neighbours = [1, -1, width, -width, 1 + width, 1 - width, width - 1, -width - 1];
const visit = new Int32Array(length);
const previous = new Int32Array(length);
const travel = new Float32Array(length);
const queue = new Int32Array(length * 2);
const priority = new Float32Array(length * 2);
let serial = 0;
let base: Uint8Array | undefined;

export function straight(a: PlanPoint, b: PlanPoint, leaves?: Leaves, radius = 0.34) {
  const n = Math.ceil(distance(a, b) / 0.23);
  for (let i = 1; i <= n; i++) {
    if (!openFloor(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, leaves, radius)) return false;
  }
  return true;
}

const edges = openings.map(o => {
  const dx = o.side ? 0.7 : 0, dz = o.side ? 0 : 0.7;
  return { a: chamber(o.x + dx, o.z + dz)!, b: chamber(o.x - dx, o.z - dz)!, o };
});

export class Navigator {
  private readonly zones = new Map<Chamber, number>();
  readonly grid: Uint8Array;
  readonly passable: Uint8Array;
  private fingerprint = '';
  version = 0;

  constructor(readonly leaves: Leaves, version = 1) {
    if (!base) {
      base = new Uint8Array(length);
      for (let i = 0; i < length; i++) base[i] = Number(openFloor(px(i), pz(i), undefined, 0.36));
    }
    this.grid = base.slice();
    this.passable = base.slice();
    this.refresh();
    // Cadet and patrol routes refer to the door version they were planned against.
    this.version = version;
  }

  refresh() {
    let state = '';
    for (const o of doors) state += String.fromCharCode(100 + 32 * Number(this.leaves[o.id].released) + Math.round(12 * this.leaves[o.id].open));
    if (state === this.fingerprint) return;
    this.fingerprint = state;
    this.version++;
    // A locked ward can disconnect an entire floor. Avoid searching the
    // accessible half of the building once per companion while it turns.
    chambers.forEach((r, i) => this.zones.set(r, i));
    for (const { a, b, o } of edges) {
      if (o.door && !this.leaves[o.id].released) continue;
      const from = this.zones.get(a), to = this.zones.get(b)!;
      if (from !== to) for (const [r, n] of this.zones) if (n === from) this.zones.set(r, to);
    }
    this.grid.set(base!);
    this.passable.set(base!);
    for (const o of doors) {
      const open = this.leaves[o.id].open;
      for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
        const k = at(o.x + i / 2, o.z + j / 2);
        if (this.grid[k] && againstDoor(px(k), pz(k), o, open, 0.36)) {
          this.grid[k] = 0;
          if (!this.leaves[o.id].released || Math.abs(open) > 0.86) this.passable[k] = 0;
        }
      }
    }
  }

  closest(point: PlanPoint, ignoreDoors: boolean | 'unlocked' = false) {
    const grid = ignoreDoors === 'unlocked' ? this.passable : ignoreDoors ? base! : this.grid;
    const origin = at(point.x, point.z);
    if (grid[origin]) return origin;
    let best = -1, nearest = Infinity;
    for (let d = 1; d <= 14; d++) {
      for (let i = -d; i <= d; i++) for (const k of [origin + i + d * width, origin + i - d * width,
        origin + d + i * width, origin - d + i * width]) {
        if (!grid[k]) continue;
        const sq = (px(k) - point.x) ** 2 + (pz(k) - point.z) ** 2;
        if (sq < nearest) {
          nearest = sq;
          best = k;
        }
      }
      if (best >= 0 && (d + 0.45) ** 2 > 4 * nearest) break;
    }
    return best;
  }

  path(a: PlanPoint, b: PlanPoint, ignoreDoors: boolean | 'unlocked' = false) {
    if (ignoreDoors === 'unlocked') {
      const startRoom = chamber(a.x, a.z), endRoom = chamber(b.x, b.z);
      if (startRoom && endRoom && this.zones.get(startRoom) !== this.zones.get(endRoom)) return [];
    }
    const clear = (start: PlanPoint, end: PlanPoint) => {
      if (ignoreDoors !== 'unlocked') return straight(start, end, ignoreDoors ? undefined : this.leaves);
      const n = Math.ceil(distance(start, end) / 0.23);
      for (let i = 1; i <= n; i++) {
        const x = start.x + (end.x - start.x) * i / n;
        const z = start.z + (end.z - start.z) * i / n;
        if (!this.passable[at(x, z)] || !openFloor(x, z, undefined, 0.34)) return false;
      }
      return true;
    };
    const grid = ignoreDoors === 'unlocked' ? this.passable : ignoreDoors ? base! : this.grid;
    const start = this.closest(a, ignoreDoors), goal = this.closest(b, ignoreDoors);
    if (start < 0 || goal < 0) return [];
    const end = spot(px(goal), pz(goal));
    if (distance(a, end) < 25 && clear(a, end)) return [end];
    let count = 0;
    const search = ++serial;
    function push(cell: number, score: number) {
      let n = count++;
      while (n) {
        const parent = (n - 1) >> 1;
        if (priority[parent] <= score) break;
        queue[n] = queue[parent];
        priority[n] = priority[parent];
        n = parent;
      }
      queue[n] = cell;
      priority[n] = score;
    }
    function pop() {
      const first = queue[0], last = queue[--count], score = priority[count];
      let n = 0;
      while (n * 2 + 1 < count) {
        let child = n * 2 + 1;
        if (child + 1 < count && priority[child + 1] < priority[child]) child++;
        if (priority[child] >= score) break;
        queue[n] = queue[child];
        priority[n] = priority[child];
        n = child;
      }
      queue[n] = last;
      priority[n] = score;
      return first;
    }
    push(start, 0);
    visit[start] = search;
    travel[start] = 0;
    while (count) {
      const c = pop();
      if (visit[c] === -search) continue;
      if (c === goal) {
        const route = [goal];
        while (route[route.length - 1] !== start) route.push(previous[route[route.length - 1]]);
        const points = [];
        let from = a;
        for (let i = route.length - 2; i >= 0;) {
          let j = Math.max(0, i - 24);
          while (j < i && !clear(from, { x: px(route[j]), z: pz(route[j]) })) j++;
          from = spot(px(route[j]), pz(route[j]));
          points.push(spot(from.x, from.z));
          i = j - 1;
        }
        return points.length ? points : [end];
      }
      visit[c] = -search;
      for (const delta of neighbours) {
        const k = c + delta;
        if (!grid[k] || visit[k] === -search) continue;
        const diagonal = Math.abs(delta) > 1 && Math.abs(delta) !== width;
        if (diagonal) {
          const horizontal = Math.sign(delta) * (Math.abs(delta) - width);
          if (!grid[c + horizontal] || !grid[k - horizontal]) continue;
        }
        const g = travel[c] + (diagonal ? Math.SQRT2 : 1);
        if (visit[k] === search && travel[k] <= g + 0.0001) continue;
        previous[k] = c;
        travel[k] = g;
        visit[k] = search;
        push(k, g + cost(k, goal) * 1.02);
      }
    }
    return [];
  }
}
