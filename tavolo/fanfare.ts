// The trumpet that greets «Banco!»: six notes, synthesised like the other sounds (no files to download).
import { playWithAudio } from '../sync/turnChime';

// Frequency, when it starts and how long it lasts (seconds): G C E G, E G
const NOTES = [[392, 0, 0.11], [523.25, 0.13, 0.11], [659.25, 0.26, 0.11], [783.99, 0.39, 0.2], [659.25, 0.62, 0.1], [783.99, 0.75, 0.75]] as const;

const draw = (ac: AudioContext) => {
  const out = ac.createGain();
  out.gain.value = 0.22;
  out.connect(ac.destination);
  for (const [f, at, long] of NOTES) {
    const t = ac.currentTime + 0.03 + at, end = t + long;
    // Brass gets brighter as it is blown harder
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(f * 1.5, t);
    lp.frequency.linearRampToValueAtTime(f * 6, t + 0.05);
    lp.frequency.linearRampToValueAtTime(f * 4, end);
    const env = ac.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + 0.02);
    env.gain.linearRampToValueAtTime(0.7, end - 0.02);
    env.gain.linearRampToValueAtTime(0, end + 0.06);
    lp.connect(env).connect(out);
    // The last note, held, trembles
    const wobble = ac.createOscillator(), depth = ac.createGain();
    wobble.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(long > 0.4 ? f * 0.012 : 0, end);
    wobble.connect(depth);
    wobble.start(t);
    wobble.stop(end + 0.08);
    for (const cents of [-4, 4]) {
      const osc = ac.createOscillator(), half = ac.createGain();
      osc.type = 'sawtooth';
      osc.detune.value = cents;
      osc.frequency.setValueAtTime(f * 0.97, t);
      osc.frequency.linearRampToValueAtTime(f, t + 0.03);
      depth.connect(osc.frequency);
      half.gain.value = 0.5;
      osc.connect(half).connect(lp);
      osc.start(t);
      osc.stop(end + 0.08);
    }
  }
};

export const playFanfare = (): void => playWithAudio(draw);
