import { FrontSide, Raycaster, Vector2, type Mesh, type PerspectiveCamera } from 'three';

import { annotate, mapX, mapY } from './campus';
import type { Atelier } from './craft';
import { course } from './directions';
import type { Hands } from './hands';
import { posts } from './intelligence';
import { campaignMap, sheet, type Pen } from './paper';
import type { Operation } from './state';

function circle(c: Pen, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
}

function mark(c: Pen, art: Atelier, s: Operation, floor: boolean) {
  c.drawImage(art.sheets.get(floor ? 'campus' : 'war')!.canvas, 0, 0);
  if (!floor) {
    let start: number[] | undefined;
    for (const i of s.trace) {
      const [, u, v] = posts[i];
      const x = u * 2048, y = v * 1280;
      c.strokeStyle = '#3c6874';
      c.lineWidth = 7;
      circle(c, x, y, 45);
      c.stroke();
      if (start) {
        c.beginPath();
        c.moveTo(start[0], start[1]);
        c.lineTo(x, y);
        c.stroke();
      }
      start = [x, y];
    }
    return;
  }
  annotate(c, s.plan.entry, s.plan.exit, s.leaves);
  const pin = (p: { x: number; z: number }, colour: string, r: number, yaw?: number) => {
    c.save();
    c.translate(mapX(p.x), mapY(p.z));
    c.fillStyle = colour; c.strokeStyle = '#fff0c8'; c.lineWidth = 2.5;
    if (yaw != null) {
      c.rotate(yaw);
      c.beginPath();
      c.moveTo(0, -r * 1.6); c.lineTo(r, r); c.lineTo(0, r * 0.55); c.lineTo(-r, r); c.closePath();
    } else circle(c, 0, 0, r);
    c.fill(); c.stroke();
    c.restore();
  };
  const { goal: [, goal], path } = course(s);
  c.save();
  if (s.plan.set && s.difficulty !== 'expert') {
    c.save();
    c.beginPath();
    c.strokeStyle = '#184975ad';
    c.lineWidth = 3.4;
    c.setLineDash([9, 6]);
    for (const p of [s.player, ...path.map(link => link.gate), goal]) c.lineTo(mapX(p.x), mapY(p.z));
    c.stroke();
    c.restore();
  }
  c.strokeStyle = '#622f25';
  c.lineWidth = 4;
  circle(c, mapX(goal.x), mapY(goal.z), 20);
  c.stroke();
  c.restore();
  for (const m of s.mates) pin(m, '#ab7928', 6.4);
  for (const g of s.guards) {
    const full = s.items.includes('watchlist');
    const tracked = full || s.markedGuards[g.name] > s.time;
    const learned = s.recon.watched.includes(g.name);
    if (!learned && !tracked) continue;
    if (learned || full) {
      c.save();
      c.beginPath();
      c.strokeStyle = '#95391f9d';
      c.lineWidth = 3; c.setLineDash([5, 8]);
      for (const p of g.patrol) c.lineTo(mapX(p.x), mapY(p.z));
      c.closePath(); c.stroke(); c.restore();
    }
    if (tracked) pin(g, '#9c2924', 9, g.yaw);
  }
  pin(s.player, '#184975', 17, s.player.yaw);
}


// Use the same ink for the papers in the world and the accessible copy.
// The private copy leaves the pristine chart on the planning table intact.
export class Atlas {
  private ray = new Raycaster();
  private point = new Vector2();
  private last = '';
  private lastUpdate = -1;
  private previousTrace = '';
  constructor(readonly art: Atelier, readonly paper: Hands['paper'], readonly wall: Mesh) {}

  campus(s: Operation) {
    const page = this.art.print('route', () => sheet(1400, 920));
    const ink = this.art.sheets.get('route')!;
    const key = [s.plan.set, s.plan.target, s.plan.entry, s.plan.exit, s.items.length, s.recon.lead, s.recon.suggested].join(':');
    if (key !== this.last || s.elapsed - this.lastUpdate > 0.21) {
      mark(ink, this.art, s, true);
      page.map!.needsUpdate = true;
      this.last = key;
      this.lastUpdate = s.elapsed;
    }
    return page;
  }

  classroom() {
    return this.art.print('classroom', () => campaignMap(true));
  }

  frontier(s: Operation) {
    if (s.trace.length === 0) return this.art.globe;
    const page = this.art.print('frontier', () => sheet(2048, 1280));
    const id = s.trace.join('/');
    if (this.previousTrace !== id) {
      mark(this.art.sheets.get('frontier')!, this.art, s, false);
      page.map!.needsUpdate = true;
      page.emissiveIntensity = this.art.globe.emissiveIntensity;
      page.side = FrontSide;
      this.previousTrace = id;
    }
    return page;
  }

  project(x: number, y: number, camera: PerspectiveCamera) {
    this.ray.setFromCamera(this.point.set(2 * x - 1, 1 - 2 * y), camera);
    const hit = this.ray.intersectObject(this.paper, false)[0]?.uv;
    return hit ? [hit.x, 1 - hit.y] : undefined;
  }

  update(s: Operation) {
    this.art.setCounters?.(s.plan.entry, s.plan.exit);
    if (s.trace.length && !s.carrying) this.wall.material = this.frontier(s);
    if (s.page !== 'map' && !(s.stage === 'present' && s.selection === 'map')) return;
    const texture = (s.page === 'map' ? this.campus(s) : this.frontier(s)).map;
    this.paper.material.map = this.paper.material.emissiveMap = texture;
  }
}
