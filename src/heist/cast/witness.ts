import { MathUtils } from 'three';

import { questions } from '../brief';
import { lerp, limit } from '../space';
import { team } from '../squad';
import type { Operation } from '../state';

const { smoothstep } = MathUtils;

export const frontRow = (index: number) => ({ x: 31.16 - 0.84 * index, y: 0, z: 80.017 });

// Share the aisle, even if the player answers several questions immediately.
// Use the saved hearing clock so a reload can resume halfway through a walk.
export function testimony(s: Operation) {
  const reports = s.recon.appeals ?? [];
  const pending = s.page === 'witness';
  let free = 0;
  for (let j = 0; j < reports.length + Number(pending); j++) {
    const report = reports[j];
    const fact = report?.fact ?? s.recon.disputed;
    if (!questions[fact]) continue;
    const index = team.indexOf(questions[fact].witness);
    const start = Math.max(free, report?.began ?? s.elapsed - s.pageTurn);
    const accepted = s.recon.witnesses.includes(fact);
    const answered = report?.answered ?? Infinity;
    if (!accepted && answered <= start) continue;
    const duration = 1.21 + index * 0.45;
    const reply = Math.max(start + duration, answered);
    const leave = accepted ? reply + 2.76 : answered;
    const walk = Math.min(duration, leave - start);
    const pivot = walk > 0.59 ? 0.34 : 0;
    const homeAt = leave + pivot + walk;
    free = homeAt + pivot;
    if (s.elapsed >= free) continue;
    const age = s.elapsed - start;
    const speaking = accepted ? s.elapsed - reply : -1;
    const travel = limit(Math.min(age, walk, homeAt - s.elapsed) / duration);
    const t = smoothstep(travel, 0, 1);
    const home = frontRow(index);
    // Pass in front of the other two cadets before turning to the panel.
    const pos = {
      x: lerp(home.x, 32.45, t * (0.53 + 0.47 * t)), y: 0,
      z: home.z - 0.894 * (1 - (1 - t) ** 3)
    };
    const length = 1.72 + 0.79 * index;
    const speed = age < walk || s.elapsed > leave + pivot ? 6 * travel * (1 - travel) * length / duration : 0;
    const turning = smoothstep(age, 0, duration);
    const facing = lerp(0.56, 1.39, turning) + 0.4 * smoothstep(speaking, 0.1, 0.61);
    const returning = s.elapsed > leave;
    // Turn back to the row on departure. A short declined step can be reversed.
    const pivoting = returning && pivot > 0;
    const yaw = pivoting ? lerp(facing, 4.17, smoothstep(s.elapsed - leave, 0, 0.49)) : facing;
    const turn = smoothstep(age, 0, 0.33) * (1 - smoothstep(s.elapsed - homeAt, -0.22, pivot));
    const phase = 4.3 * length * (returning ? 2 * smoothstep(walk / duration, 0, 1) - t : t);
    const lower = accepted ? smoothstep(speaking, 2.26, 2.75) : smoothstep(s.elapsed - leave, 0, 0.34);
    const raise = smoothstep(t, 0.51, 0.94) * (1 - lower);
    return { index, pos, speed, yaw, turn, pivoting, phase, raise, speaking, returning };
  }
}

export type Testimony = ReturnType<typeof testimony>;
