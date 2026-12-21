// Coin sounds synthesised with Web Audio: no audio files to download.
// A struck coin rings at a few inharmonic frequencies (those of a thin metal disc);
// smaller coins ring higher. Banknotes are paper: they rustle and slap, with no ring.
import { COIN_MM, isNote, type Impact } from './coinPhysics';

const MODES = [1, 1.73, 2.38, 3.12, 4.05];
type Ctor = typeof AudioContext;

export class CoinSound {
  enabled = true;
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private recent: number[] = [];

  /** Call from a tap or click: browsers only start audio after a user gesture. */
  unlock() {
    const AC: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
    if (!AC || !this.enabled) return;
    if (!this.ac) {
      let ac: AudioContext | null = null;
      try {
        ac = new AC();
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 8;
        const master = ac.createGain(); master.gain.value = .9; master.connect(comp); comp.connect(ac.destination);
        const noise = ac.createBuffer(1, ac.sampleRate * .2, ac.sampleRate);
        const ch = noise.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
        this.master = master; this.noise = noise; this.ac = ac;
      } catch {
        // Construction or setup refused (limits, privacy): stay silent; the next tap may retry
        if (ac) { try { void ac.close().catch(() => {}); } catch { /* already closed */ } }
        this.ac = null; this.master = null; this.noise = null;
        return;
      }
    }
    // 'interrupted' is iOS after a lock screen or a call; resume handles both, and a closed context just rejects
    if (this.ac.state !== 'running') void this.ac.resume().catch(() => {});
  }

  /** Release the audio context (the plate unmounted); a later unlock() recreates it. */
  close() {
    const ac = this.ac;
    this.ac = null; this.master = null; this.noise = null; this.recent = [];
    if (ac && ac.state !== 'closed') void ac.close().catch(() => {});
  }

  play({ kind, coin, strength }: Impact) {
    const ac = this.ac;
    if (!this.enabled || !ac || !this.master || ac.state !== 'running') return;
    const now = ac.currentTime; this.recent = this.recent.filter(x => now - x < .05);
    if (this.recent.length > 7) return;       // a handful of coins at once is enough
    this.recent.push(now);
    const t = now + .004, s = Math.min(1, Math.max(.05, strength));
    const d = coin.d;
    if (isNote(d)) {                           // paper: a soft slap and a short rustle, no ringing
      if (kind === 'pocket') {                 // caught in the hand / pulled away: a soft paper swish
        this.tick(t, .28 * s, 2400, .8, .09);
        this.tick(t + .03, .18 * s, 1200, .8, .07);
      } else {
        this.tick(t, .5 * s, d === 1000 ? 1300 : 1700, .7, .055);
        this.tick(t + .012, .28 * s, 2900, 1.1, .04);
      }
      return;
    }
    const f0 = 2300 * (22 / COIN_MM[d]) * (.96 + Math.random() * .08);
    if (kind === 'plate') {                    // on porcelain: dry tap and a short ring
      this.tick(t, .55 * s, 4800, .9, .014);
      this.ping(t, 1500 + Math.random() * 250, .09 * s, .08);
      MODES.slice(0, 4).forEach((r, i) => this.ping(t, f0 * r, .15 * s / (i + 1), .2 - i * .03));
    } else if (kind === 'coin') {              // on another coin: brighter, rings longer
      this.tick(t, .35 * s, 7500, 1.2, .008);
      MODES.forEach((r, i) => this.ping(t, f0 * 1.12 * r, .17 * s / (i + 1), .5 - i * .07));
    } else if (kind === 'rattle') {            // the last wobbles before it lies flat
      this.tick(t, .22 * s, 4200, 2.5, .006);
      this.ping(t, f0 * 2.38, .035 * s, .05);
    } else {                                   // caught in the hand: muffled
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1900; lp.connect(this.master); // master is set while ac is
      for (let k = 0; k < 2; k++) {
        this.tick(t + k * .035, .5 * s, 2200, .8, .02, lp);
        MODES.slice(0, 3).forEach((r, i) => this.ping(t + k * .035, f0 * .8 * r, .12 * s / (i + 1), .09, lp));
      }
    }
  }

  private ping(t: number, f: number, g: number, decay: number, dest: AudioNode = this.master!) {
    const ac = this.ac!, o = ac.createOscillator(), e = ac.createGain();
    o.frequency.value = f;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + .0015); e.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o.connect(e); e.connect(dest); o.start(t); o.stop(t + decay + .03);
  }

  private tick(t: number, g: number, fc: number, q: number, dur: number, dest: AudioNode = this.master!) {
    const ac = this.ac!, n = ac.createBufferSource(), bp = ac.createBiquadFilter(), e = ac.createGain();
    n.buffer = this.noise!; bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = q;
    e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0001, t + dur);
    n.connect(bp); bp.connect(e); e.connect(dest); n.start(t, Math.random() * .1); n.stop(t + dur + .02);
  }
}
