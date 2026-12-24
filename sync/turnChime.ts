// Two rising notes when your turn starts: the watch page's only sound. Synthesised with Web Audio like the
// coin sounds, but in a module of its own: the page keeps away from the plate's code. The fanfare of
// «Banco!» (tavolo/fanfare.ts) plays through the same audio.
type Ctor = typeof AudioContext;

const NOTES = [659.25, 880]; // E5, A5
const STEP = 0.16; // seconds between the two
// A resume that only succeeds on some later tap would ring out of turn
const TOO_LATE_MS = 1000;

let audio: AudioContext | null = null;

/** Call from a tap: browsers only start audio after a user gesture. */
export function unlockChime(): void {
  const AC: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
  if (!AC) return;
  try {
    if (!audio || audio.state === 'closed') audio = new AC();
    // 'interrupted' is iOS after a lock screen or a call
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch {
    // refused (limits, privacy): stay silent, the next tap may retry
  }
}

const ring = (ac: AudioContext) => {
  NOTES.forEach((frequency, i) => {
    const at = ac.currentTime + 0.01 + i * STEP;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
    osc.connect(gain).connect(ac.destination);
    osc.start(at);
    osc.stop(at + 0.5);
  });
};

/** Plays now or not at all: silent until unlockChime() has run after a tap. */
export function playWithAudio(draw: (ac: AudioContext) => void): void {
  const ac = audio;
  if (!ac || ac.state === 'closed') return;
  const asked = Date.now();
  const play = () => {
    if (ac.state === 'running' && Date.now() - asked < TOO_LATE_MS) draw(ac);
  };
  if (ac.state === 'running') play();
  else void ac.resume().then(play, () => {});
}

export const playTurnChime = (): void => playWithAudio(ring);
