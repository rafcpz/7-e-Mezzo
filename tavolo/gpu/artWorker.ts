// Paints the textures of the table, away from the page's thread: it takes a second or two on a phone, and
// the game must answer taps meanwhile. Coins get a relief (normals, wear, roughness) and a metal; notes and
// their motifs are invented, not copies of the real ones. The cloth is the app's own felt.
import type { CoinDenom, NoteDenom } from '../coinPhysics';
import { COIN_DENOMS, NOTE_DENOMS } from './poses';
import type { ArtName, ArtReply, ArtRequest } from './art';

type RGB = [number, number, number];
type G2 = OffscreenCanvasRenderingContext2D;
type Bytes = Uint8Array<ArrayBuffer>;
const S = 512, NOTE_W = 1024, NOTE_H = 512, FELT = 1024;
const canvas = (w: number, h = w) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
const NORDIC: RGB = [231, 201, 128], COPPER: RGB = [226, 158, 122], NICKEL: RGB = [214, 212, 206], BRASS: RGB = [226, 204, 142];
const FONT = 'Figtree, system-ui, sans-serif';
// Outer metal, inner metal (two-metal coins), number, unit
const LOOK: Record<CoinDenom, [RGB, RGB | null, string, string]> = { 200: [NICKEL, BRASS, '2', 'EURO'], 100: [BRASS, NICKEL, '1', 'EURO'], 50: [NORDIC, null, '50', 'CENT'], 20: [NORDIC, null, '20', 'CENT'], 10: [NORDIC, null, '10', 'CENT'], 5: [COPPER, null, '5', 'CENT'], 2: [COPPER, null, '2', 'CENT'], 1: [COPPER, null, '1', 'CENT'] };

function star(g: G2, x: number, y: number, r: number, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + i * Math.PI / 5, q = i % 2 ? r * .42 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}
// Three passes of a moving average: almost a Gaussian
function blur(a: Float32Array, w: number, h: number, r: number) {
  let s = a; const t = new Float32Array(a.length);
  for (let n = 0; n < 3; n++) {
    for (let y = 0; y < h; y++) for (let x = 0, sum = 0, o = y * w; x < w + r; x++) { sum += s[o + Math.min(x, w - 1)]; if (x > 2 * r) sum -= s[o + x - 2 * r - 1]; if (x >= r) t[o + x - r] = sum / Math.min(x + 1, 2 * r + 1); }
    const u = new Float32Array(a.length);
    for (let x = 0; x < w; x++) for (let y = 0, sum = 0; y < h + r; y++) { sum += t[Math.min(y, h - 1) * w + x]; if (y > 2 * r) sum -= t[(y - 2 * r - 1) * w + x]; if (y >= r) u[(y - r) * w + x] = sum / Math.min(y + 1, 2 * r + 1); }
    s = u;
  }
  return s;
}
const gray = (g: G2) => {
  const { width, height } = g.canvas, d = g.getImageData(0, 0, width, height).data, o = new Float32Array(width * height);
  for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255;
  return o;
};

// A head in profile (2 €, 20c and 10c)
function head(g: G2, c: number, R: number, laurel: boolean) {
  g.save(); g.translate(c - R * .02, c + R * .04); g.scale(R, R);
  const P = [[.16, .60], [.13, .36], [.24, .30], [.33, .27], [.30, .19], [.35, .14], [.32, .08], [.42, .02], [.31, -.16], [.31, -.30], [.20, -.48], [-.02, -.56], [-.24, -.48], [-.36, -.28], [-.35, -.02], [-.24, .16], [-.22, .36], [-.40, .56], [-.12, .66]];
  g.beginPath(); P.forEach((p, i) => { const n = P[(i + 1) % P.length], m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; if (i) g.quadraticCurveTo(p[0], p[1], m[0], m[1]); else g.moveTo(m[0], m[1]); }); g.closePath(); g.fill();
  g.strokeStyle = '#909090'; g.lineWidth = .022;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-.10, -.12, .12 + i * .042, 2.6 + i * .05, 5.2 + i * .03); g.stroke(); }
  g.beginPath(); g.ellipse(.21, -.10, .055, .025, .1, 0, 7); g.stroke(); g.beginPath(); g.arc(-.07, .02, .06, 1, 6); g.stroke();
  if (laurel) { g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { const a = 3.1 + i * .27; g.beginPath(); g.ellipse(-.03 + Math.cos(a) * .40, -.14 + Math.sin(a) * .40, .085, .03, a + 1.0, 0, 7); g.fill(); } }
  g.restore();
}
function motif(g: G2, d: CoinDenom, c: number, R: number) {
  g.lineCap = 'round';
  if (d === 200) head(g, c, R * .86, true);
  else if (d === 100) {                      // a man in the circle and the square
    g.lineWidth = R * .02; g.beginPath(); g.arc(c, c - R * .02, R * .56, 0, 7); g.stroke(); g.strokeRect(c - R * .47, c - R * .40, R * .94, R * .94);
    for (const [y, yy] of [[-.24, -.24], [-.24, -.44]]) { g.lineWidth = R * .065; g.beginPath(); g.moveTo(c - R * .47, c + R * yy); g.lineTo(c, c + R * y); g.lineTo(c + R * .47, c + R * yy); g.stroke(); }
    g.lineWidth = R * .09; for (const x of [.07, .30]) { g.beginPath(); g.moveTo(c - R * x, c + R * .50); g.lineTo(c, c + R * .06); g.lineTo(c + R * x, c + R * .50); g.stroke(); }
    g.beginPath(); g.ellipse(c, c - R * .06, R * .125, R * .24, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(c, c - R * .38, R * .075, R * .10, 0, 0, 7); g.fill();
  } else if (d === 50) {                     // a star-shaped pavement
    g.lineWidth = R * .035;
    for (let k = 0; k < 12; k++) { g.save(); g.translate(c, c); g.rotate(k * Math.PI / 6); g.beginPath(); g.ellipse(0, -R * .30, R * .15, R * .30, 0, 0, 7); g.stroke(); g.restore(); }
    g.beginPath(); g.arc(c, c, R * .62, 0, 7); g.stroke(); g.beginPath(); g.arc(c, c, R * .12, 0, 7); g.fill();
  } else if (d === 5) {                      // an arena
    for (let r = 0; r < 3; r++) { const y = c + R * (.34 - r * .27); g.fillRect(c - R * .62, y - R * .23, R * 1.24, R * .235); g.fillStyle = '#505050'; for (let i = 0; i < 8; i++) { const x = c + R * (-.54 + i * .154), w = R * .045; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w, y - R * .10); g.arc(x, y - R * .10, w, Math.PI, 0); g.lineTo(x + w, y); g.fill(); } g.fillStyle = '#e6e6e6'; }
  } else if (d <= 2) {                       // a tower, a castle
    if (d === 2) { g.fillRect(c - R * .34, c + R * .16, R * .68, R * .34); g.beginPath(); g.moveTo(c - R * .30, c + R * .14); g.quadraticCurveTo(c - R * .2, c - R * .2, c, c - R * .26); g.quadraticCurveTo(c + R * .2, c - R * .2, c + R * .30, c + R * .14); g.fill(); g.lineWidth = R * .05; g.beginPath(); g.moveTo(c, c - R * .2); g.lineTo(c, c - R * .66); g.stroke(); }
    else { g.fillRect(c - R * .5, c - R * .12, R, R * .5); for (let i = 0; i < 4; i++) g.fillRect(c + R * (-.56 + i * .32), c - R * .24, R * .16, R * .64); }
  } else head(g, c, R * .92, d === 10);
}
/** A face as [normal x, normal y, wear, roughness] and as [colour]. */
function coinFace(d: CoinDenom, back: boolean): [Bytes, Bytes] {
  const g = canvas(S), c = S / 2, R = S * .49; const [outer, inner, num, unit] = LOOK[d];
  g.fillStyle = '#505050'; g.fillRect(0, 0, S, S); g.fillStyle = g.strokeStyle = '#e6e6e6';
  if (!back) {
    const K = R / 48, X = (x: number) => c + (x - 50) * K;
    for (let i = 0; i < 12; i++) { const a = (i * 30 - 90) * Math.PI / 180, sx = 50 + 40 * Math.cos(a), sy = 50 + 40 * Math.sin(a); if (sx < 24 && sy > 28 && sy < 72) continue; star(g, X(sx), X(sy), 2.5 * K); }
    g.lineWidth = K * .8; g.strokeStyle = '#b4b4b4'; for (let i = 0; i < 6; i++) { const x = 60 + i * 3.4, h = Math.sqrt(33 ** 2 - (x - 50) ** 2); g.beginPath(); g.moveTo(X(x), X(50 - h)); g.lineTo(X(x), X(50 + h)); g.stroke(); }
    g.fillStyle = '#505050'; g.fillRect(X(57), X(44), 28 * K, 12 * K); g.fillStyle = '#f0f0f0';
    g.textAlign = 'left'; let size = (num.length > 1 ? 34 : 46) * K; g.font = `800 ${size}px ${FONT}`; const w = g.measureText(num).width, room = (num.length > 1 ? 38 : 33) * K; if (w > room) g.font = `800 ${size *= room / w}px ${FONT}`;
    g.fillText(num, X(num.length > 1 ? 18 : 23), X(50) + size * .35); g.textAlign = 'center'; g.font = `800 ${9.4 * K}px ${FONT}`; g.fillText(unit, X(71), X(53.3));
  } else {
    motif(g, d, c, R * (inner ? .78 : .86)); g.fillStyle = '#e6e6e6';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; star(g, c + Math.cos(a) * R * .80, c + Math.sin(a) * R * .80, R * .05, a + Math.PI / 2); }
  }
  const h0 = gray(g), soft = blur(h0, S, S, 1), wide = blur(h0, S, S, 6), h = new Float32Array(S * S);
  // Scratches and grain: the coin has been through many pockets
  const q = canvas(S); q.fillStyle = '#808080'; q.fillRect(0, 0, S, S);
  for (let i = 0; i < 520; i++) { q.strokeStyle = `rgba(${Math.random() < .7 ? '0,0,0' : '255,255,255'},${Math.random() * .35})`; q.lineWidth = .5 + Math.random() * .9; const x = Math.random() * S, y = Math.random() * S, a = Math.random() * 6.3, l = 8 + Math.random() ** 3 * 150; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * l / 2 + 4, y + Math.sin(a) * l / 2, x + Math.cos(a + .1) * l, y + Math.sin(a + .1) * l); q.stroke(); }
  const scr = gray(q), patina = blur(Float32Array.from({ length: S * S }, Math.random), S, S, 14);
  const N = new Uint8Array(S * S * 4), C = new Uint8Array(S * S * 4);
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const r = Math.hypot(x - c, y - c) / R, sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    let v = soft[i] * 2.3 + wide[i] * 5; const rim = sm(.885, .925, r); v = v * (1 - rim) + rim * 6.6 - sm(.965, 1, r) * 3;
    if (inner) v -= 1.5 * (sm(.655, .668, r) - sm(.682, .695, r));
    h[i] = v + (scr[i] - .5) * .9 + (Math.random() - .5) * .16;
  }
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const l = h[y * S + Math.max(0, x - 1)], r = h[y * S + Math.min(S - 1, x + 1)], u = h[Math.max(0, y - 1) * S + x], b = h[Math.min(S - 1, y + 1) * S + x];
    let nx = (l - r) * .42, ny = (b - u) * .42; const il = 1 / Math.hypot(nx, ny, 1); nx *= il; ny *= il;
    const cav = Math.min(1, Math.max(0, .80 + (h0[i] - wide[i]) * .9 - (soft[i] < .5 ? Math.max(0, wide[i] - .32) * .9 : 0))), p = (patina[i] - .5) * 9;
    const rad = Math.hypot(x - c, y - c) / R, m = inner && rad < .675 ? inner : outer, t = 1 - .10 * Math.max(-1, Math.min(1, p));
    N.set([nx * 127 + 128, ny * 127 + 128, cav * 255, 255 * Math.min(.6, Math.max(.2, .31 + p * .05 + (1 - cav) * .25))], i * 4);
    C.set([m[0] * t, m[1] * t * (1 - .02 * p), m[2] * t * (1 - .05 * p), 255], i * 4);
  }
  return [N, C];
}
function noteFace(d: NoteDenom, back: boolean): Bytes {
  const w = NOTE_W, h = NOTE_H, g = canvas(w, h);
  const st = d === 1000 ? { a: '#D9A5A3', b: '#C27779', c: '#AE6162', ink: '#5E1C28', acc: '#E7C987' } : { a: '#AEBFC2', b: '#7E979F', c: '#667F89', ink: '#1B323D', acc: '#DCCB94' };
  const bg = g.createLinearGradient(0, 0, w, h * .4); bg.addColorStop(0, '#D3CDBC'); bg.addColorStop(.28, st.a); bg.addColorStop(.62, st.b); bg.addColorStop(1, st.c); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = st.ink; g.lineWidth = 1.1;                                       // arabesques
  for (let i = 0; i < 46; i++) { g.globalAlpha = .13; g.beginPath(); for (let x = 0; x <= w; x += 6) { const y = h * (i / 45) + Math.sin(x * .011 + i * .21) * 26 + Math.sin(x * .031 - i * .33) * 9; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  for (let j = 0; j < 40; j++) { g.globalAlpha = .16; g.beginPath(); for (let t = 0; t <= 6.3; t += .05) { const r = 62 + 40 * Math.sin(t * 6 + j * .157) * Math.cos(j * .078); g.lineTo(w * (back ? .84 : .43) + Math.cos(t) * r, h * .46 + Math.sin(t) * r); } g.closePath(); g.stroke(); }
  g.fillStyle = st.ink; g.globalAlpha = .92; g.textBaseline = 'alphabetic';
  if (!back) {
    g.font = `800 ${h * .30}px ${FONT}`; g.fillText(d === 1000 ? '10' : '5', w * .055, h * .86); g.font = `800 ${h * .095}px ${FONT}`; g.fillText('EURO', w * .055, h * .52);
    g.globalAlpha = .8; g.fillStyle = st.acc; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; star(g, w * .165 + Math.cos(a) * 58, h * .24 + Math.sin(a) * 58, 12); }
    // a doorway: arches one inside the other
    const x0 = w * .70, b = h * .90; for (let r = 6; r >= 0; r--) { const R = 44 + r * 19; g.globalAlpha = 1; g.fillStyle = r % 2 ? st.acc : r ? st.c : '#D8CFB8'; g.beginPath(); g.moveTo(x0 - R, b); g.lineTo(x0 - R, h * .44); g.arc(x0, h * .44, R, Math.PI, 0); g.lineTo(x0 + R, b); g.closePath(); g.fill(); g.globalAlpha = .7; g.lineWidth = 2; g.stroke(); if (r) for (let a = 0; a <= 14; a++) { const t = Math.PI + a * Math.PI / 14; g.lineWidth = 1; g.globalAlpha = .45; g.beginPath(); g.moveTo(x0 + Math.cos(t) * (R - 19), h * .44 + Math.sin(t) * (R - 19)); g.lineTo(x0 + Math.cos(t) * R, h * .44 + Math.sin(t) * R); g.stroke(); } }
    // the silvery stripe
    const s = g.createLinearGradient(w * .90, 0, w * .965, h); ['#D9DEE2', '#A9B8C6', '#E8E3C8', '#B9C9C0', '#DDD3E0', '#C2CBD2'].forEach((c, i) => s.addColorStop(i / 5, c)); g.globalAlpha = .95; g.fillStyle = s; g.fillRect(w * .90, 0, w * .065, h);
  } else {
    const y = h * .66; g.lineWidth = 2; g.fillStyle = st.acc; g.globalAlpha = .9; g.beginPath(); g.moveTo(w * .10, y - 96); g.lineTo(w * .74, y - 96); g.lineTo(w * .74, y + 50);
    for (let i = 3; i >= 0; i--) { const cx = w * (.18 + i * .16); g.lineTo(cx + 58, y + 50); g.arc(cx, y + 6, 58, 0, Math.PI, true); g.lineTo(cx - 58, y + 50); } g.lineTo(w * .10, y + 50); g.closePath(); g.fill(); g.globalAlpha = .7; g.stroke();
    for (let i = 0; i < 28; i++) { g.globalAlpha = .4; g.beginPath(); g.moveTo(w * (.10 + i * .0237), y - 96); g.lineTo(w * (.10 + i * .0237), y - 74); g.stroke(); }
    g.fillStyle = st.ink; g.globalAlpha = .92; g.font = `800 ${h * .24}px ${FONT}`; g.fillText(d === 1000 ? '10' : '5', w * .055, h * .29); g.font = `800 ${h * .09}px ${FONT}`; g.fillText('EURO', w * .80, h * .90);
  }
  g.globalAlpha = 1; const p = g.getImageData(0, 0, w, h).data;
  const dirt = blur(Float32Array.from({ length: w * h }, Math.random), w, h, 22);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const e = Math.min(x, y, w - 1 - x, h - 1 - y), m = (.93 + (dirt[i] - .5) * 2.2) * (e < 26 ? .90 + .1 * e / 26 : 1), n = (Math.random() - .5) * 9; p[i * 4] = p[i * 4] * m + n; p[i * 4 + 1] = p[i * 4 + 1] * m * .99 + n; p[i * 4 + 2] = p[i * 4 + 2] * m * .955 + n; }
  return new Uint8Array(p);
}

/** The cloth, from the texture of the page's background: its light and dark also give its relief. */
async function felt(url: string): Promise<Bytes> {
  const w = FELT, m = w - 1, g = canvas(w), reply = await fetch(url);
  if (!reply.ok) throw new Error(`felt: ${reply.status}`);
  g.drawImage(await createImageBitmap(await reply.blob()), 0, 0, w, w);
  const d = g.getImageData(0, 0, w, w).data, h = Float32Array.from({ length: w * w }, (_, i) => d[i * 4 + 1] / 255), o = new Uint8Array(w * w * 4);
  const s = blur(h, w, w, 1), average = s.reduce((a, b) => a + b, 0) / s.length;
  for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i++) {
    const nx = (s[y * w + (x - 1 & m)] - s[y * w + (x + 1 & m)]) * 9, ny = (s[(y + 1 & m) * w + x] - s[(y - 1 & m) * w + x]) * 9, q = 1 / Math.hypot(nx, ny, 1);
    o.set([nx * q * 127 + 128, ny * q * 127 + 128, Math.max(0, Math.min(1, .5 + (h[i] - average) * 3)) * 255, 255], i * 4);
  }
  return o;
}

function half(a: Bytes, w: number, h: number): Bytes {
  const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
    const i = (y * 2 * w + x * 2) * 4 + c;
    o[(y * W + x) * 4 + c] = (a[i] + a[i + 4] + a[i + w * 4] + a[i + w * 4 + 4] + 2) >> 2;
  }
  return o;
}

// The page has no DOM types for a worker's own scope: this is the part used here
const scope = self as unknown as { fonts: FontFaceSet; postMessage(m: ArtReply, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<ArtRequest>) => void) | null };

const send = (name: ArtName, layer: number, a: Bytes, w: number, h: number) => {
  const mips = [a];
  for (let W = w, H = h; Math.min(W, H) > 4; W >>= 1, H >>= 1) mips.push(half(mips[mips.length - 1], W, H));
  scope.postMessage({ name, layer, mips }, mips.map(m => m.buffer));
};

scope.onmessage = async ({ data }) => {
  try {
    // Without the font the numbers fall back to the system's
    await new FontFace('Figtree', `url(${data.font})`, { weight: '400 800' }).load().then(f => scope.fonts.add(f)).catch(() => {});
    COIN_DENOMS.forEach((d, i) => [false, true].forEach((back, j) => {
      const [relief, colour] = coinFace(d, back);
      send('relief', i * 2 + j, relief, S, S);
      send('metal', i * 2 + j, colour, S, S);
    }));
    NOTE_DENOMS.forEach((d, i) => [false, true].forEach((back, j) => send('paper', i * 2 + j, noteFace(d, back), NOTE_W, NOTE_H)));
    send('felt', 0, await felt(data.felt), FELT, FELT);
    scope.postMessage({ done: true });
  } catch (e) {
    scope.postMessage({ error: String(e) });
  }
};
