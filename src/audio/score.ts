import type { SoundFrame, SoundScene } from './types';

// Lengths in seconds before MP3 padding. Each ending overlaps the next
// downbeat in the source edit, except the single victory cadence.
export const movements = {
  standards: 73.72,
  highwall: 108.166,
  chalk: 101.236,
  ledger: 121.75,
  watch: 102.79,
  postern: 106.95,
  departure: 57
} as const;
export type Movement = keyof typeof movements;

const scores: Record<SoundScene, Movement> = {
  title: 'standards',
  race: 'highwall',
  mats: 'chalk',
  briefing: 'watch',
  heist: 'ledger',
  escape: 'postern',
  presentation: 'standards',
  victory: 'departure',
  loss: 'ledger'
};

/** Give the last guard time to pass before bringing back the quiet strings. */
export class Score {
  movement: Movement = 'standards';
  private previous?: SoundScene;
  private pursuit = 0;
  private study = 0;
  private inside = 0;
  private movementTime = 0;
  private alternate = false;

  advance(seconds: number, frame: SoundFrame) {
    const { scene, tension = 0, room } = frame;
    const changed = scene !== this.previous;
    this.previous = scene;
    if (changed) {
      this.study = this.pursuit = this.inside = this.movementTime = 0;
      this.alternate = false;
    }
    this.movementTime += seconds;
    let next = scores[scene];
    if (scene === 'heist') {
      if (tension > 0.68) this.pursuit = 12;
      else if (tension < 0.4) this.pursuit = Math.max(0, this.pursuit - seconds);
      const inStudy = frame.study ?? room === 'office';
      this.inside = inStudy ? this.inside + seconds : 0;
      this.study = this.inside > 0.55 ? 4 : Math.max(0, this.study - seconds);
      if (this.pursuit) next = 'postern';
      else {
        // Alternate the two night cues on long reconnaissance routes. Entering
        // the study overrides the cycle. A glance through a doorway does not.
        if (!this.study && this.movementTime >= movements[this.movement]) {
          this.alternate = this.movement === 'ledger';
        }
        if (this.study || this.alternate) next = 'watch';
      }
    }
    if (next !== this.movement) this.movementTime = 0;
    this.movement = next;
    return next;
  }
}
