import type { RiderPose } from '../../rider';
import type { Point } from '../../sim/course';
import { angle, distance, heading, lerp, limit, openFloor, relative } from '../space';
import type { Cadet } from '../squad';
import type { Operation } from '../state';
import { rolling, rollTime } from '../staves';
import type { Step } from './track';

function ease(v: number) {
  const t = limit(v);
  return t * t * (3 - 2 * t);
}

/** A short step from the staging point puts the helper at the other stave.
 * Follow the moving edge while the chart is rolling, then step back to the
 * simulated position before the player can move again. */
export class Brace {
  private age = -1;
  private phase = 0;
  private x = 0;
  private z = 0;
  private speed = 0;
  private weight = 0;
  private side = 1;
  private yaw = 0;
  readonly edge = { x: 0, y: 0, z: 0 };

  constructor(private readonly map: Point) {}

  approach(p: Step, c: Cadet, s: Operation) {
    const { map, edge } = this;
    const age = rollTime - s.folding, t = rolling(s.folding).curl;
    const side = c.aim.point.z < map.z ? -1 : 1;
    // One turn of the 4.5 m sheet stands about 15 cm proud of the plane.
    // Put the pads of the fingers on the outside of the curl.
    edge.x = map.x - 0.184;
    edge.y = map.y - 0.49;
    edge.z = map.z + side * (1 - t) * 2.22;
    const yaw = Math.PI / 2 - side * (0.31 + t * 0.61);
    const stance = relative(edge, yaw, -0.537);
    const step = ease(age / 0.89) * ease((s.folding - 0.41) / 0.464) * ease((2.86 - distance(p, stance)) / 1.19);
    const x = lerp(p.x, stance.x, step), z = lerp(p.z, stance.z, step);
    if (openFloor(x, z, s.leaves, 0.3) && Math.hypot(x - s.player.x, z - s.player.z) > 0.587) {
      p.x = x;
      p.z = z;
    }
    const dt = age - this.age;
    if (this.age < 0 || dt < 0 || dt > 0.12) {
      this.phase = p.gait;
      this.speed = p.speed;
    } else if (dt > 0) {
      const stride = Math.min(Math.hypot(p.x - this.x, p.z - this.z), 3.6 * dt);
      this.speed = lerp(this.speed, stride / dt, 1 - Math.exp(-dt * 13));
      this.phase += Math.PI * stride / (0.63 + 0.085 * this.speed);
    }
    this.age = age;
    this.x = p.x;
    this.z = p.z;
    p.yaw += angle(heading(p, edge) - p.yaw) * ease(age / 0.36) * ease((s.folding - 0.42) / 0.28);
    p.gait = this.phase;
    p.speed = this.speed;
    this.side = side;
    this.yaw = p.yaw;
    this.weight = ease((1.15 - distance(p, edge)) / 0.467) * ease(age / 0.56) * ease((s.folding - 0.47) / 0.29);
  }

  grip(pose: RiderPose) {
    const { edge, weight } = this;
    if (!weight) return;
    pose.leftHand = { ...edge, y: edge.y - 0.141 };
    pose.rightHand = { ...edge, y: edge.y + 0.172 };
    // Both palms bear against the east wall, even as the helper turns.
    const x = Math.sin(this.yaw), z = Math.cos(this.yaw), dir = -this.side;
    pose.leftGrip = { fingers: [dir * x, 0.22, dir * z], palm: [z, 0, -x], weight, curl: 0.23 };
    pose.rightGrip = { fingers: [dir * x, -0.16, dir * z], palm: [z, 0, -x], weight, curl: 0.28 };
  }
}
