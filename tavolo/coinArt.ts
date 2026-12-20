// Coin artwork painted once per denomination and side on offscreen canvases,
// then drawn every frame with the coin's position, turn, tilt and shadow.
import { DENOMS, wobbleTilt, type Coin, type Denom } from './coinPhysics';

type Metal = 'nordic' | 'copper' | 'nickel' | 'brass';
const METAL: Record<Metal, { hi: string; base: string; lo: string; edge: string }> = {
  nordic: { hi: '#F7E7A6', base: '#D3AE52', lo: '#9A7428', edge: '#7E5E1E' },
  copper: { hi: '#F2B48C', base: '#BC6B40', lo: '#7C3A1A', edge: '#5E2A12' },
  nickel: { hi: '#FBFCFD', base: '#C4C8CC', lo: '#868B91', edge: '#5F6368' },
  brass:  { hi: '#FAEBB0', base: '#D5B24F', lo: '#97752A', edge: '#7A5C1C' },
};
// 1 € has a silver centre in a gold ring; 2 € the other way round.
const LOOK: Record<Denom, { outer: Metal; inner?: Metal; num: string; unit: string }> = {
  200: { outer: 'nickel', inner: 'brass', num: '2', unit: 'EURO' },
  100: { outer: 'brass', inner: 'nickel', num: '1', unit: 'EURO' },
  50: { outer: 'nordic', num: '50', unit: 'CENT' },
  20: { outer: 'nordic', num: '20', unit: 'CENT' },
  10: { outer: 'nordic', num: '10', unit: 'CENT' },
  5: { outer: 'copper', num: '5', unit: 'CENT' },
  2: { outer: 'copper', num: '2', unit: 'CENT' },
  1: { outer: 'copper', num: '1', unit: 'CENT' },
};

// Dark text colour of the common face, per denomination's metal (from the reference EuroCoin)
const INK: Record<Denom, string> = {
  200: '#4A3B09', 100: '#323F4B', 50: '#4D3B06', 20: '#4D3B06', 10: '#4D3B06', 5: '#3D1907', 2: '#3D1907', 1: '#3D1907',
};

const SP = 200, SR = SP / 2 - 4;   // sprite size, and the coin's radius inside it
type Sprites = Record<Denom, { front: HTMLCanvasElement; back: HTMLCanvasElement }>;
let sprites: Sprites | null = null, rig: HTMLCanvasElement, shadow: HTMLCanvasElement;

function canvas(w: number) { const c = document.createElement('canvas'); c.width = c.height = w; return c; }
function ctx2d(c: HTMLCanvasElement) { return c.getContext('2d')!; }

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
// Raised relief: the shape a little lighter, with a dark lower edge and a bright upper edge
function relief(g: CanvasRenderingContext2D, paint: (mg: CanvasRenderingContext2D) => void) {
  const m = canvas(SP), mg = ctx2d(m); mg.fillStyle = mg.strokeStyle = '#000'; paint(mg);
  const tint = (col: string) => { const t = canvas(SP), tg = ctx2d(t); tg.drawImage(m, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = col; tg.fillRect(0, 0, SP, SP); return t; };
  g.drawImage(tint('rgba(40,25,5,.5)'), 1.6, 1.8);
  g.drawImage(tint('rgba(255,255,255,.7)'), -1.2, -1.2);
  g.drawImage(tint('rgba(255,255,255,.16)'), 0, 0);
}
function metalDisc(g: CanvasRenderingContext2D, r: number, m: Metal) {
  const M = METAL[m], c = SP / 2, grad = g.createRadialGradient(c, c, r * .1, c, c, r);
  grad.addColorStop(0, M.base); grad.addColorStop(.7, M.base); grad.addColorStop(.93, M.lo); grad.addColorStop(1, M.lo);
  g.fillStyle = grad; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
  if ('createConicGradient' in g) {         // brushed-metal sheen that turns with the coin
    const cg = g.createConicGradient(Math.random() * 6, c, c);
    for (let i = 0; i <= 16; i++) cg.addColorStop(i / 16, i % 2 ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.12)');
    g.save(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = cg; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); g.restore();
  }
}
function paintCoin(d: Denom, side: 'front' | 'back') {
  const s = LOOK[d], cv = canvas(SP), g = ctx2d(cv), c = SP / 2, R = SR;
  metalDisc(g, R, s.outer);
  if (s.inner) { metalDisc(g, R * .66, s.inner); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, R * .66, 0, 7); g.stroke(); }
  // Rim: the metal's own colour, a darker band with a dark inner edge, no white
  g.strokeStyle = METAL[s.outer].lo; g.globalAlpha = .55; g.lineWidth = R * .08; g.beginPath(); g.arc(c, c, R * .955, 0, 7); g.stroke(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1.2, R * .02); g.beginPath(); g.arc(c, c, R * .915, 0, 7); g.stroke();
  if (side === 'front') {
    // Common side, laid out like the reference EuroCoin (0-100 box, radius 48), flat dark ink, no relief
    const k = R / 48, X = (x: number) => c + (x - 50) * k, Y = (y: number) => c + (y - 50) * k, ink = INK[d];
    const FONT = 'Figtree, system-ui, sans-serif';
    g.fillStyle = ink; g.globalAlpha = .75;
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 - 90) * Math.PI / 180, sx = 50 + 41.5 * Math.cos(a), sy = 50 + 41.5 * Math.sin(a);
      if (sx < 24 && sy > 28 && sy < 72) continue;
      star(g, X(sx), Y(sy), 2.3 * k);
    }
    g.globalAlpha = .22; g.strokeStyle = ink; g.lineWidth = k;
    for (const [x, y0, y1] of [[63, 22, 78], [68, 19, 81], [73, 22, 78]]) { g.beginPath(); g.moveTo(X(x), Y(y0)); g.lineTo(X(x), Y(y1)); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = ink; g.textBaseline = 'alphabetic';
    // Numeral: left edge at svg x 23 (one digit) or 19 (two), size 42 / fitted so its right edge stays left of x 56
    // (the three lines start at 63 and the unit word's left edge is about 59), so it can never touch the unit.
    g.textAlign = 'left';
    const left = s.num.length > 1 ? 19 : 23, maxRight = 56;
    let size = (s.num.length > 1 ? 34 : 42) * k;
    g.font = `800 ${size}px ${FONT}`;
    const w = g.measureText(s.num).width, room = (maxRight - left) * k;
    if (w > room) { size *= room / w; g.font = `800 ${size}px ${FONT}`; }
    g.fillText(s.num, X(left), Y(62));
    g.textAlign = 'center'; g.font = `800 ${8.5 * k}px ${FONT}`;
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${.5 * k}px`;
    g.fillText(s.unit, X(71), Y(53));
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  } else {
    relief(g, mg => {                        // Italian national side: ring of stars, RI monogram, year
      mg.textBaseline = 'middle'; mg.textAlign = 'center';
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; star(mg, c + Math.cos(a) * R * .79, c + Math.sin(a) * R * .79, R * .055); }
      mg.lineWidth = R * .03; mg.beginPath(); mg.arc(c, c, R * .58, 0, 7); mg.stroke();
      mg.font = `600 ${R * .36}px 'Bodoni Moda', serif`; mg.fillText('RI', c, c - R * .04);
      mg.font = `700 ${R * .13}px Figtree, system-ui, sans-serif`; mg.fillText('2002', c, c + R * .34);
    });
  }
  const img = g.getImageData(0, 0, SP, SP), px = img.data;   // fine grain
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { const n = (Math.random() - .5) * 16; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return cv;
}
// Light that stays put while the coin turns: lamp highlight top left, rim lit on one side
function paintRig() {
  const cv = canvas(SP), g = ctx2d(cv), c = SP / 2, R = SR;
  g.beginPath(); g.arc(c, c, R, 0, 7); g.clip();
  const sp = g.createRadialGradient(c - R * .4, c - R * .45, 0, c - R * .4, c - R * .45, R * .9);
  sp.addColorStop(0, 'rgba(255,255,255,.55)'); sp.addColorStop(.3, 'rgba(255,255,255,.16)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sp; g.fillRect(0, 0, SP, SP);
  const dome = g.createRadialGradient(c - R * .2, c - R * .25, R * .3, c, c, R * 1.05);
  dome.addColorStop(0, 'rgba(0,0,0,0)'); dome.addColorStop(1, 'rgba(0,0,0,.32)');
  g.fillStyle = dome; g.fillRect(0, 0, SP, SP);
  const rim = g.createLinearGradient(c - R, c - R, c + R, c + R);
  rim.addColorStop(0, 'rgba(255,255,255,.75)'); rim.addColorStop(.45, 'rgba(255,255,255,0)'); rim.addColorStop(.6, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,.5)');
  g.strokeStyle = rim; g.lineWidth = R * .08; g.beginPath(); g.arc(c, c, R * .96, 0, 7); g.stroke();
  return cv;
}
function paintShadow() {
  const cv = canvas(64), g = ctx2d(cv), sh = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  sh.addColorStop(0, 'rgba(0,0,0,.9)'); sh.addColorStop(.55, 'rgba(0,0,0,.6)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, 0, 64, 64); return cv;
}

/** Paints every coin once the fonts are in (or after 1.5 s without them). */
export async function paintCoins() {
  if (sprites) return;
  await Promise.race([
    Promise.all([document.fonts.load('700 40px Figtree'), document.fonts.load("600 40px 'Bodoni Moda'")]).catch(() => {}),
    new Promise(r => setTimeout(r, 1500)),
  ]);
  const all = {} as Sprites;
  for (const d of DENOMS) all[d] = { front: paintCoin(d, 'front'), back: paintCoin(d, 'back') };
  rig = paintRig(); shadow = paintShadow(); sprites = all;
}
export const coinsPainted = () => sprites !== null;

/** A coin face as an image URL, for buttons. */
export function coinImage(d: Denom, size = 104) {
  const cv = canvas(size), g = ctx2d(cv);
  if (sprites) { g.drawImage(sprites[d].front, 0, 0, size, size); g.drawImage(rig, 0, 0, size, size); }
  return cv.toDataURL();
}

export interface PlateGeom { cx: number; cy: number; R: number }

export function drawCoin(g: CanvasRenderingContext2D, c: Coin, P: PlateGeom) {
  if (!sprites) return;
  const px = P.cx + c.x * P.R, py = P.cy + c.y * P.R;
  const flying = c.state === 'air' || c.state === 'out';
  const tilt = flying ? c.flip : wobbleTilt(c), phi = flying ? c.flipAxis : c.phase;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const side = ct < 0 ? (c.side === 'front' ? 'back' : 'front') : c.side;
  const rp = c.r * P.R * (1 + c.z * .55), k = Math.max(Math.abs(ct), .03);
  // shadow on the plate or the felt: further away and fainter the higher the coin
  const lift = 1 + c.z * .6;
  g.globalAlpha = c.alpha * .5 / (1 + c.z * 6);
  g.drawImage(shadow, px + (.025 + c.z * .35) * P.R - rp * 1.12 * lift, py + (.04 + c.z * .6) * P.R - rp * 1.12 * lift, rp * 2.24 * lift, rp * 2.24 * lift);
  g.globalAlpha = c.alpha;
  g.save();
  g.translate(px, py - c.z * P.R * .18);
  g.rotate(phi);
  const thick = rp * .14 * Math.abs(st);
  if (thick > .3) {                         // the coin's edge when it is tilted
    g.fillStyle = METAL[LOOK[c.d].outer].edge;
    g.beginPath(); g.ellipse(0, thick, rp, rp * k, 0, 0, 7); g.fill(); g.fillRect(-rp, 0, rp * 2, thick);
  }
  g.scale(1, k);
  const rs = rp * (SP / 2) / SR;
  g.save(); g.rotate(c.ang - phi); g.drawImage(sprites[c.d][side], -rs, -rs, rs * 2, rs * 2); g.restore();
  g.rotate(-phi); g.drawImage(rig, -rs, -rs, rs * 2, rs * 2);
  g.restore();
  g.globalAlpha = 1;
}

