// A browser may cap animation callbacks below the display's refresh rate.
// Sample while the loading curtain is up so scene complexity cannot set the
// target. Return to 60 as soon as the browser consistently offers it.
export class Cadence {
  private fast = 0;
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

  frame(dt: number) {
    if (this.target < 60) {
      this.fast = dt < 0.84 / this.target ? this.fast + 1 : 0;
      if (this.fast >= 5) this.target = Math.min(60, Math.round(1 / dt));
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
