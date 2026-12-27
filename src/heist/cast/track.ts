import type { Mobile } from '../movement';
import { angle, lerp, limit } from '../space';

export type Step = Pick<Mobile, 'x' | 'y' | 'z' | 'yaw' | 'gait' | 'speed'>;

const tick = 0.05;
const rest = (): Step => ({ x: 0, y: 0, z: 0, yaw: 0, gait: 0, speed: 0 });

function copy(dest: Step, src: Step) {
  dest.x = src.x;
  dest.y = src.y;
  dest.z = src.z;
  dest.yaw = src.yaw;
  dest.speed = src.speed;
  dest.gait = src.gait;
}

/** Patrols and orders run at 20 Hz. Interpolate one simulation step behind
 * the latest pose, keeping footfall phase, facing and ground contact together. */
export class Track {
  readonly pose = rest();
  private readonly from = rest();
  private readonly to = rest();
  private time = -1;
  private span = tick;
  private source?: Step;
  private shift = 0;
  private facing = 0;

  sample(body: Step, time: number, remainder: number, dt: number, lean = 0) {
    const { from, to, pose } = this;
    const stamp = time - remainder;
    const elapsed = stamp - this.time;
    if (this.source !== body || Math.abs(elapsed) > 1e-6) {
      const jump = this.source !== body || elapsed <= 0 || elapsed > 2 * tick + 1e-6 ||
        Math.hypot(to.x - body.x, to.y - body.y, to.z - body.z) > 0.68;
      copy(from, jump ? body : to);
      copy(to, body);
      this.span = jump ? tick : elapsed;
      this.time = stamp;
      this.source = body;
      if (jump) this.shift = lean;
      if (lean) this.facing = body.yaw;
    }
    const t = limit(1 - (tick - remainder) / this.span);
    // Hands extend over the planning table. Ease back to the simulated
    // position as the group breaks away, before people begin to turn.
    this.shift += (lean - this.shift) * (1 - Math.exp(-dt * 12));
    pose.x = lerp(from.x, to.x, t) + Math.sin(this.facing) * this.shift;
    pose.y = lerp(from.y, to.y, t);
    pose.z = lerp(from.z, to.z, t) - Math.cos(this.facing) * this.shift;
    pose.yaw = from.yaw + angle(to.yaw - from.yaw) * t;
    pose.speed = lerp(from.speed, to.speed, t);
    pose.gait = lerp(from.gait, to.gait, t);
    return pose;
  }
}
