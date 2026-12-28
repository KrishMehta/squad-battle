// Sample the browser clock behind the loading curtain. During play, require
// both regular intervals and spare render time before accepting a new cap.
export class Cadence {
  private fast = 0;
  private slower?: { frames: number; seconds: number; idle: number };
  private intervals: number[] = [];
  target = 60;

  observe(dt: number) {
    if (dt <= 0 || dt > 0.2 || this.intervals.length >= 16) return;
    this.intervals.push(dt);
    if (this.intervals.length === 16) {
      const sorted = [...this.intervals].sort((a, b) => a - b);
      const interval = sorted[3];
      if (sorted[11] - interval < 0.0015) {
        this.target = Math.min(60, Math.max(30, Math.round(1 / interval)));
      }
    }
  }

  frame(dt: number, check?: (ready: () => void) => void) {
    if (this.target < 60) {
      this.fast = dt < 0.84 / this.target ? this.fast + 1 : 0;
      if (this.fast >= 5) {
        this.target = dt < 0.018 ? 60 : Math.round(1 / dt);
        this.fast = 0;
      }
    }
    if (!check || dt < 1.2 / this.target || dt > 0.037) {
      this.slower = undefined;
      return this.target;
    }

    let sample = this.slower;
    if (!sample || Math.abs(dt - sample.seconds / sample.frames) > 0.003) {
      sample = this.slower = { frames: 0, seconds: 0, idle: 0 };
    }
    sample.frames++;
    sample.seconds += dt;
    if (sample.frames === 20) {
      if (sample.idle >= 3) this.target = Math.max(30, Math.round(sample.frames / sample.seconds));
      this.slower = undefined;
    } else if (sample.frames % 4 === 0) {
      // Delayed callbacks belong only to this sample, even after a pause.
      check(() => sample.idle++);
    }
    return this.target;
  }

  probe() {
    let previous = 0, count = 0;
    const sample = (now: number) => {
      if (previous && !document.hidden) this.observe((now - previous) / 1000);
      previous = now;
      if (this.intervals.length < 16 && ++count < 32) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }
}
