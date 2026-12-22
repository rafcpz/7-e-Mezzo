// Coin and banknote artwork painted once per denomination and side on offscreen canvases,
// then drawn every frame with the piece's position, turn, tilt and shadow.
import { DENOMS, NOTE_MM, isNote, wobbleTilt, type Coin, type CoinDenom, type Denom, type NoteDenom } from './coinPhysics';
import { toScreen, type PlateGeom } from './plateGeom';

type Metal = 'nordic' | 'copper' | 'nickel' | 'brass';
const METAL: Record<Metal, { hi: string; base: string; lo: string; edge: string }> = {
  nordic: { hi: '#F7E7A6', base: '#D3AE52', lo: '#9A7428', edge: '#7E5E1E' },
  copper: { hi: '#F2B48C', base: '#BC6B40', lo: '#7C3A1A', edge: '#5E2A12' },
  nickel: { hi: '#FBFCFD', base: '#C4C8CC', lo: '#868B91', edge: '#5F6368' },
  brass:  { hi: '#FAEBB0', base: '#D5B24F', lo: '#97752A', edge: '#7A5C1C' },
};
// 1 € has a silver centre in a gold ring; 2 € the other way round.
const LOOK: Record<CoinDenom, { outer: Metal; inner?: Metal; num: string; unit: string }> = {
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
const INK: Record<CoinDenom, string> = {
  200: '#4A3B09', 100: '#323F4B', 50: '#4D3B06', 20: '#4D3B06', 10: '#4D3B06', 5: '#3D1907', 2: '#3D1907', 1: '#3D1907',
};

// Banknote colours: the real 5 € is grey-blue, the 10 € rose-red.
type NoteStyle = { base: string; hi: string; lo: string; ink: string; accent: string };
const NOTE_LOOK: Record<NoteDenom, NoteStyle> = {
  1000: { base: '#D9A0A4', hi: '#F3D2D3', lo: '#B2747A', ink: '#6B2E35', accent: '#EBCB74' },
  500: { base: '#A9B8BE', hi: '#DCE5E8', lo: '#7E9099', ink: '#2F434D', accent: '#E3CE86' },
};
const NW = 320;   // banknote sprite width in px (height follows the real note's aspect ratio)

const SP = 200, SR = SP / 2 - 4;   // coin sprite size, and the coin's radius inside it
type Sprite = { front: HTMLCanvasElement; back: HTMLCanvasElement; w: number; h: number };
type Sprites = Record<Denom, Sprite>;
let sprites: Sprites | null = null, rig: HTMLCanvasElement, shadow: HTMLCanvasElement;

function canvas(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctx2d(c: HTMLCanvasElement) { return c.getContext('2d')!; }
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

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
function paintCoin(d: CoinDenom, side: 'front' | 'back') {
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
const noteSpriteSize = (d: NoteDenom) => ({ w: NW, h: Math.round(NW * NOTE_MM[d].h / NOTE_MM[d].w) });

// A banknote: rounded paper rectangle, soft guilloche waves, an arch window / bridge and the numeral.
// 5 € and 10 € follow the real notes' colours (grey-blue and rose-red), painted in the same flat style as the coins.
function paintNote(d: NoteDenom, side: 'front' | 'back') {
  const st = NOTE_LOOK[d], { w, h } = noteSpriteSize(d);
  const cv = canvas(w, h), g = ctx2d(cv), pad = 3, r = 10;
  const FONT = 'Figtree, system-ui, sans-serif';
  const spacing = (px: number) => { if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`; };
  g.save(); roundRect(g, pad, pad, w - pad * 2, h - pad * 2, r); g.clip();
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, st.hi); bg.addColorStop(.45, st.base); bg.addColorStop(1, st.lo);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // fine wavy lines, like the printed guilloche of a real note
  g.strokeStyle = st.ink; g.globalAlpha = .10; g.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    for (let x = 0; x <= w; x += 8) { const y = h * (.22 + i * .115) + Math.sin(x * .05 + i * 1.3) * 6; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = .35; g.lineWidth = 2; roundRect(g, pad + 5, pad + 5, w - pad * 2 - 10, h - pad * 2 - 10, r - 4); g.stroke();
  g.globalAlpha = 1; g.fillStyle = st.ink; g.strokeStyle = st.ink;
  if (side === 'front') {
    // numeral and unit on the left, stars above, an arch window on the right
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 ${h * (d === 1000 ? .42 : .5)}px ${FONT}`;
    g.fillText(d === 1000 ? '10' : '5', w * .085, h * .70);
    g.font = `800 ${h * .115}px ${FONT}`; spacing(h * .015);
    g.fillText('EURO', w * .09, h * .84); spacing(0);
    g.globalAlpha = .8;
    for (let i = 0; i < 6; i++) star(g, w * .13 + i * w * .045, h * .15, h * .035);
    g.globalAlpha = 1;
    const ax = w * .62, aw = w * .22, ab = h * .80, at = h * .22, ar = aw / 2;
    g.fillStyle = st.accent; g.globalAlpha = .8;
    g.beginPath(); g.moveTo(ax, ab); g.lineTo(ax, at + ar); g.arc(ax + ar, at + ar, ar, Math.PI, 0); g.lineTo(ax + aw, ab); g.closePath(); g.fill();
    g.globalAlpha = .75; g.lineWidth = 2.5; g.stroke();
    g.lineWidth = 1.3; g.globalAlpha = .5;
    g.beginPath(); g.moveTo(ax + aw * .33, ab); g.lineTo(ax + aw * .33, at + ar); g.arc(ax + ar, at + ar, ar * .34, Math.PI, 0); g.lineTo(ax + aw * .67, ab); g.stroke();
    g.beginPath(); g.moveTo(ax + aw / 2, at + ar * 1.1); g.lineTo(ax + aw / 2, ab); g.stroke();
  } else {
    // back: a two-arch bridge under a ring of stars
    g.fillStyle = st.accent; g.globalAlpha = .82;
    const bw = w * .46, bx = (w - bw) / 2, by = h * .68, bh = h * .34, ar = bw / 4, spring = by - bh * .35;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, spring);
    g.arc(bx + ar, spring, ar, Math.PI, 0); g.lineTo(bx + ar * 2, spring);
    g.arc(bx + ar * 3, spring, ar, Math.PI, 0); g.lineTo(bx + bw, by); g.closePath(); g.fill();
    g.globalAlpha = .78; g.lineWidth = 2.5; g.stroke();
    g.lineWidth = 1.4; g.globalAlpha = .55;
    g.beginPath(); g.moveTo(bx - w * .05, by); g.lineTo(bx + bw + w * .05, by); g.stroke();
    g.beginPath(); g.moveTo(bx + ar * 2, spring); g.lineTo(bx + ar * 2, by); g.stroke();
    g.globalAlpha = .75;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; star(g, w / 2 + Math.cos(a) * w * .17, h * .2 + Math.sin(a) * h * .11, h * .03); }
    g.globalAlpha = 1; g.fillStyle = st.ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 ${h * .1}px ${FONT}`; spacing(h * .012);
    g.fillText('EURO', w / 2, h * .93); spacing(0);
  }
  g.restore();
  // paper edge and grain
  g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = 2; roundRect(g, pad, pad, w - pad * 2, h - pad * 2, r); g.stroke();
  const img = g.getImageData(0, 0, w, h), px = img.data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { const n = (Math.random() - .5) * 10; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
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
// Soft round shadow: a smooth falloff from the centre so there is no hard rim around a coin
function paintShadow() {
  const cv = canvas(64), g = ctx2d(cv), sh = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  sh.addColorStop(0, 'rgba(0,0,0,.85)'); sh.addColorStop(.35, 'rgba(0,0,0,.62)'); sh.addColorStop(.6, 'rgba(0,0,0,.34)');
  sh.addColorStop(.82, 'rgba(0,0,0,.10)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, 0, 64, 64); return cv;
}

// Blur margin around a banknote's shadow sprite, in sprite pixels
const NOTE_SHADOW_PAD = 26;
let noteShadows: Record<NoteDenom, HTMLCanvasElement> | null = null;

// Soft rounded-rectangle shadow matching a banknote's shape: stacked growing rounded rects, so no ctx.filter is needed
function paintNoteShadow(d: NoteDenom) {
  const { w, h } = noteSpriteSize(d), pad = NOTE_SHADOW_PAD, passes = 14;
  const cv = canvas(w + pad * 2, h + pad * 2), g = ctx2d(cv);
  g.fillStyle = '#000'; g.globalAlpha = .05;
  for (let i = 0; i < passes; i++) {
    const grow = (i / (passes - 1)) * pad;
    roundRect(g, pad - grow, pad - grow, w + grow * 2, h + grow * 2, 10 + grow * .55);
    g.fill();
  }
  return cv;
}

let painting: Promise<void> | null = null;

async function paintAll() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([
      document.fonts.load('700 40px Figtree'),
      document.fonts.load('800 40px Figtree'),   // the coin numeral and unit word
      document.fonts.load("600 40px 'Bodoni Moda'"),
    ]).catch(() => {}),
    new Promise<void>(r => { timer = setTimeout(r, 1500); }),
  ]);
  clearTimeout(timer);                         // fonts won: no dangling timer
  const all = {} as Sprites;
  for (const d of DENOMS) {
    if (isNote(d)) {
      const { w, h } = noteSpriteSize(d);
      all[d] = { front: paintNote(d, 'front'), back: paintNote(d, 'back'), w, h };
    } else {
      all[d] = { front: paintCoin(d, 'front'), back: paintCoin(d, 'back'), w: SP, h: SP };
    }
  }
  rig = paintRig(); shadow = paintShadow();
  noteShadows = { 1000: paintNoteShadow(1000), 500: paintNoteShadow(500) };
  sprites = all;
}

/** Paints every coin and banknote once the fonts are in (or after 1.5 s without them). Concurrent callers await the same painting. */
export function paintCoins(): Promise<void> {
  if (sprites) return Promise.resolve();
  return (painting ??= paintAll().finally(() => { painting = null; }));
}
export const coinsPainted = () => sprites !== null;

// Data URLs of the faces, cached per piece and size (only filled once the sprites exist).
const faceUrls = new Map<string, string>();

/** A coin face as an image URL, for buttons. */
export function coinImage(d: CoinDenom, size = 104) {
  if (!sprites) return canvas(size).toDataURL();   // not painted yet: blank image, not cached
  const key = `${d}:${size}`;
  const cached = faceUrls.get(key);
  if (cached !== undefined) return cached;
  const cv = canvas(size), g = ctx2d(cv);
  g.drawImage(sprites[d].front, 0, 0, size, size); g.drawImage(rig, 0, 0, size, size);
  const url = cv.toDataURL();
  faceUrls.set(key, url);
  return url;
}

/** A banknote front as an image URL, for the bet buttons; height follows the note's aspect ratio. */
export function noteImage(d: NoteDenom, width = 148) {
  const sp = sprites?.[d];
  const h = Math.round(width * (sp ? sp.h / sp.w : NOTE_MM[d].h / NOTE_MM[d].w));
  if (!sp) return canvas(width, h).toDataURL();    // not painted yet: blank image, not cached
  const key = `${d}:note:${width}`;
  const cached = faceUrls.get(key);
  if (cached !== undefined) return cached;
  const cv = canvas(width, h), g = ctx2d(cv);
  g.drawImage(sp.front, 0, 0, width, h);
  const url = cv.toDataURL();
  faceUrls.set(key, url);
  return url;
}

// Height reads more in a tilted view: this is how far up the screen a piece one radius high is drawn
const lifted = (P: PlateGeom, flat: number) => flat + (1 - P.tilt) * .4;

// A banknote: flat rectangle, turned in the plane by c.ang, foreshortened by its flutter (c.flip).
function drawNote(g: CanvasRenderingContext2D, c: Coin, P: PlateGeom) {
  const d = c.d as NoteDenom, sp = sprites![d], nsh = noteShadows![d];
  const { x: px, y: py } = toScreen(P, c.x, c.y);
  const ct = Math.cos(c.flip);
  const side = ct < 0 ? (c.side === 'front' ? 'back' : 'front') : c.side;
  const lift = 1 + c.z * .6, w = c.hl * 2 * P.R, h = c.hw * 2 * P.R;
  const scale = w / sp.w;                        // screen px per sprite px
  const sw = w + 2 * NOTE_SHADOW_PAD * scale, sh = h + 2 * NOTE_SHADOW_PAD * scale;
  // Soft rounded-rectangle shadow that follows the note's rotation and flutter; wider and fainter when it flies
  g.save();
  g.globalAlpha = c.alpha * .72 / (1 + c.z * 5);
  g.translate(px + (.02 + c.z * .32) * P.R, py + (.035 + c.z * .55) * P.R * P.tilt);
  g.scale(1, P.tilt);
  g.rotate(c.ang);
  g.scale(lift, Math.max(Math.abs(ct), .05) * lift);
  g.drawImage(nsh, -sw / 2, -sh / 2, sw, sh);
  g.restore();
  g.globalAlpha = c.alpha;
  g.save();
  g.translate(px, py - c.z * P.R * lifted(P, .22));
  g.scale(1, P.tilt);
  g.rotate(c.ang);
  g.scale(1, Math.max(Math.abs(ct), .05));
  g.drawImage(side === 'front' ? sp.front : sp.back, -w / 2, -h / 2, w, h);
  g.restore();
  g.globalAlpha = 1;
}

export function drawCoin(g: CanvasRenderingContext2D, c: Coin, P: PlateGeom) {
  if (!sprites) return;
  if (isNote(c.d)) { drawNote(g, c, P); return; }
  const { x: px, y: py } = toScreen(P, c.x, c.y);
  const flying = c.state === 'air' || c.state === 'out';
  const tilt = flying ? c.flip : wobbleTilt(c), phi = flying ? c.flipAxis : c.phase;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const side = ct < 0 ? (c.side === 'front' ? 'back' : 'front') : c.side;
  const rp = c.r * P.R * (1 + c.z * .55), k = Math.max(Math.abs(ct), .03);
  // Shadow on the plate or the felt: a tight contact shadow under the coin plus a softer one that
  // spreads and fades as it lifts (light comes from the top left, so shadows fall down-right)
  const lift = 1 + c.z * .6;
  // Shadows lie on the plate, so the table's tilt squashes them with it
  const cast = (alpha: number, x: number, y: number, r: number) => {
    g.save();
    g.globalAlpha = alpha;
    g.translate(px + x * P.R, py + y * P.R * P.tilt);
    g.scale(1, P.tilt);
    g.drawImage(shadow, -r, -r, r * 2, r * 2);
    g.restore();
  };
  cast(c.alpha * .34 / (1 + c.z * 9), .012, .022, rp * 1.14);
  cast(c.alpha * .46 / (1 + c.z * 5), .02 + c.z * .32, .035 + c.z * .55, rp * 1.42 * lift);
  g.globalAlpha = c.alpha;
  g.save();
  g.translate(px, py - c.z * P.R * lifted(P, .18));
  if (P.tilt < 1) {                         // seen from a seat, a coin shows its side
    const depth = rp * .16;
    g.fillStyle = METAL[LOOK[c.d].outer].edge;
    g.beginPath(); g.ellipse(0, depth, rp, rp * k * P.tilt, 0, 0, 7); g.fill(); g.fillRect(-rp, 0, rp * 2, depth);
  }
  g.scale(1, P.tilt);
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

