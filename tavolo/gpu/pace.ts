// Keeps the table fluid on a slow phone: when frames take too long, the drawing's resolution goes down.
const SLOW_MS = 1000 / 45;
const FRAMES = 90;
const STEPS = [2, 1.5, 1];

export class Pace {
  /** Most device pixels drawn per CSS pixel. */
  scale = STEPS[0];
  private sum = 0;
  private count = 0;
  private before = 0;      // average frame before the last step down
  private stopped = false;

  /** Takes the time between two frames of a moving table; true when `scale` has changed. */
  sample(ms: number): boolean {
    if (this.stopped || ms > 250) return false; // a pause, not a slow frame
    this.sum += ms;
    if (++this.count < FRAMES) return false;
    const average = this.sum / this.count, step = STEPS.indexOf(this.scale);
    this.sum = 0; this.count = 0;
    if (this.before && average > this.before * .9) {
      // Fewer pixels did not help: the phone is capped (power saving), so keep the sharper picture
      this.stopped = true;
      this.scale = STEPS[step - 1];
      return true;
    }
    this.before = 0;
    if (average <= SLOW_MS || step === STEPS.length - 1) return false;
    this.before = average;
    this.scale = STEPS[step + 1];
    return true;
  }
}
