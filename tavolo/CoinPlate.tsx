// The plate with its coins. React draws the plate and whatever goes on it (the pot amount);
// the coins live outside React: physics in CoinWorld, painted on a canvas over the page,
// so a moving coin never re-renders a component. The loop sleeps when every coin is still.
// Where the device can, the WebGPU drawing of the whole table (tavolo/gpu/) takes over when it is ready:
// a second canvas behind the page fades in while this 2D drawing fades out. If it breaks, the 2D one is back.
import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { CoinWorld, toCoins, type Coin, type Denom, type Point } from './coinPhysics';
import { drawCoin, paintCoins, type PlateGeom } from './coinArt';
import { CoinSound } from './coinSound';
import { graphicsMode, graphicsPlan, whenVisible } from './graphics';
import type { TableRenderer, View } from './gpu/renderer';
import type { Motion, TableLight } from '../settings';

export interface CoinPlateHandle {
  /** Throw an amount into the plate from an element (a player's card), in real coins. */
  throwIn(cents: number, from?: Element | null): Promise<void>;
  /** Take an amount out of the plate, making change if needed, and send it to an element. */
  takeOut(cents: number, to?: Element | null): Promise<void>;
  /** Send every coin in the plate to an element (the dealer closing the bank). */
  clear(to?: Element | null): Promise<void>;
  /** Make the plate hold exactly this amount, in these pieces, with no flight (undo, resuming a saved game, the end of a move). */
  sync(cents: number, pieces?: Denom[]): void;
}

interface Props {
  ref?: Ref<CoinPlateHandle>;
  sound?: boolean;
  motion?: Motion;
  size?: string;            // CSS width of the plate
  place?: string;           // where the plate sits: a change paints the coins again, though its size is the same
  table?: View['table'];    // the tabletop around the plate, for the WebGPU drawing
  light?: TableLight;
  onGraphics?: (on: boolean) => void; // the WebGPU drawing is on screen, or no longer
  children?: ReactNode;     // drawn above the coins, e.g. the pot amount
}

const systemReducesMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether coins and cards must appear in place instead of moving. */
export const isMotionReduced = (motion: Motion) => motion === 'none' || (motion === 'auto' && systemReducesMotion());

const FADE_MS = 500; // as .flat-table in index.css
const NO_TABLE: View['table'] = { x: 0, y: 0, a: 1.6, b: 1.6 };

const byLayer = (a: Coin, b: Coin) => a.layer - b.layer;
const byZ = (a: Coin, b: Coin) => a.z - b.z;

export default function CoinPlate({ ref, sound = true, motion = 'auto', size = 'min(74vw, 300px)', place, table = NO_TABLE, light = 'alogena', onGraphics, children }: Props) {
  const plateRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Lazy refs: constructing the world and the sound only once per mount, not on every render
  const worldRef = useRef<CoinWorld | null>(null);
  const audioRef = useRef<CoinSound | null>(null);
  if (worldRef.current === null) worldRef.current = new CoinWorld();
  if (audioRef.current === null) audioRef.current = new CoinSound();
  const world = worldRef.current;
  const audio = audioRef.current;
  const loop = useRef<{ wake: () => void; waiters: { done: () => boolean; resolve: () => void }[] }>({ wake: () => {}, waiters: [] }).current;

  audio.enabled = sound;
  const motionRef = useRef(motion); motionRef.current = motion;
  const sceneRef = useRef({ table, light }); sceneRef.current = { table, light };
  const onGraphicsRef = useRef(onGraphics); onGraphicsRef.current = onGraphics;
  const reducedMotion = () => isMotionReduced(motionRef.current);

  useEffect(() => {
    const canvas = canvasRef.current!, g = canvas.getContext('2d')!;
    let dpr = 1, last = 0, alive = true, running = false;
    let raf = 0, resizeRaf = 0;
    const drawn = { cx: NaN, cy: NaN, R: NaN };   // where the plate was last drawn, in viewport coordinates
    const geom = (): PlateGeom => { const r = plateRef.current!.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width / 2 }; };
    // The WebGPU drawing, once ready; `flat` is false when it has taken over and this canvas is empty
    let gpu: TableRenderer | null = null, flat = true, losses = 0, fade = 0;
    // Sprites are 200 px: past 2x a larger backing store costs a lot of fill rate for no visible gain
    const applyResize = () => {
      resizeRaf = 0;
      if (!alive) return;
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = flat ? innerWidth * dpr : 1; canvas.height = flat ? innerHeight * dpr : 1;
      loop.wake();
    };
    // Mobile URL bars fire resize in bursts: coalesce to one backing-store reallocation per frame
    const requestResize = () => { if (!resizeRaf) resizeRaf = requestAnimationFrame(applyResize); };
    // Reused every frame so drawing allocates no arrays for the coin lists
    const rest: Coin[] = [], flying: Coin[] = [];
    const frame = (t: number) => {
      raf = 0;
      if (!alive) return;
      const dt = Math.min(.033, last ? (t - last) / 1000 : 1 / 60); last = t;
      for (let i = 0; i < 2; i++) world.step(dt / 2, i => audio.play(i));
      const P = geom(); drawn.cx = P.cx; drawn.cy = P.cy; drawn.R = P.R;
      let final = true;
      if (gpu) {
        // An error here must not stop the loop, or the coins and whoever waits for them would hang
        try { final = gpu.frame(world, dt, { cx: P.cx, cy: P.cy, r: P.R, ...sceneRef.current }); } catch { giveUp(); }
      }
      if (flat) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
        rest.length = 0; flying.length = 0;
        for (const c of world.coins) {
          if (c.state === 'rest') rest.push(c);
          else if (c.state === 'air' || c.state === 'out') flying.push(c);
        }
        rest.sort(byLayer); flying.sort(byZ);
        for (const c of rest) drawCoin(g, c, P);
        for (const c of flying) drawCoin(g, c, P);
      }
      // Resolve waiters before deciding to sleep, so none is left pending while the loop rests
      if (loop.waiters.length) {
        let keep = 0;
        for (const w of loop.waiters) {
          if (w.done()) w.resolve();
          else loop.waiters[keep++] = w;
        }
        loop.waiters.length = keep;
      }
      // Nothing moves and nobody is waiting: sleep at once (until()/wake() restart the loop)
      if (world.isIdle() && !loop.waiters.length && final) { running = false; last = 0; if (surface) surface.dataset.still = 'true'; return; }
      if (surface) delete surface.dataset.still;
      raf = requestAnimationFrame(frame);
    };
    loop.wake = () => { if (alive && !running) { running = true; raf = requestAnimationFrame(frame); } };
    // First sizing is immediate so the plate can draw right away; repaint once the sprites are ready
    applyResize();
    paintCoins().then(() => { if (alive) loop.wake(); });

    let surface: HTMLCanvasElement | null = null;
    const showFlat = () => {
      clearTimeout(fade);
      gpu?.destroy(); gpu = null;
      surface?.remove(); surface = null;
      flat = true; canvas.style.opacity = '1';
      applyResize();
    };
    const giveUp = () => { showFlat(); onGraphicsRef.current?.(false); };
    const startGpu = async () => {
      const mode = graphicsMode();
      if (mode === '2d' || !navigator.gpu) return;
      // Its own canvas, new at every attempt: one that had a lost device is not used again
      const behind = Object.assign(document.createElement('canvas'), { className: 'table-canvas' });
      behind.setAttribute('aria-hidden', 'true'); behind.dataset.testid = 'table-canvas';
      document.body.append(behind);
      try {
        const { createRenderer } = await import('./gpu/renderer');
        const made = await createRenderer(behind, () => {
          if (!alive) return;
          losses++;
          giveUp();
          if (graphicsPlan(losses) === 'retry') void whenVisible().then(() => { if (alive) return startGpu(); });
        }, mode === 'prova' ? { scale: .25, stillFrames: 4 } : undefined);
        if (!alive) { made.destroy(); behind.remove(); return; }
        surface = behind; gpu = made;
        loop.wake();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); // the first frame is sent
        await made.ready();
        if (!alive || gpu !== made) return;
        behind.style.opacity = '1'; canvas.style.opacity = '0';
        onGraphicsRef.current?.(true);
        fade = window.setTimeout(() => { flat = false; applyResize(); }, FADE_MS);
      } catch {
        // This device cannot: the 2D drawing stays
        if (alive && surface === behind) giveUp(); else behind.remove();
      }
    };
    void startGpu();
    const ro = new ResizeObserver(() => loop.wake()); ro.observe(plateRef.current!);
    // Browsers only let audio start inside a user gesture: iOS unlocks on the end of a touch, not its start
    const unlock = () => audio.unlock();
    const unlockEvents = ['pointerdown', 'pointerup', 'click', 'touchend'] as const;
    // A scroll matters only if it moved the plate on screen (the fixed canvas coins follow it)
    // or coins are in motion; scrolling a list sideways needs no redraw of a resting plate
    const onScroll = () => {
      if (world.hasMoving()) { loop.wake(); return; }
      const P = geom();
      if (P.cx !== drawn.cx || P.cy !== drawn.cy || P.R !== drawn.R) loop.wake();
    };
    // Some phones drop the picture of a page left in the background
    const onVisible = () => { if (document.visibilityState === 'visible') loop.wake(); };
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('resize', requestResize); addEventListener('scroll', onScroll, { passive: true, capture: true });
    for (const type of unlockEvents) document.addEventListener(type, unlock, { passive: true });
    return () => {
      alive = false; clearTimeout(fade); gpu?.destroy(); surface?.remove(); cancelAnimationFrame(raf); cancelAnimationFrame(resizeRaf);
      ro.disconnect(); document.removeEventListener('visibilitychange', onVisible); removeEventListener('resize', requestResize); removeEventListener('scroll', onScroll, { capture: true });
      for (const type of unlockEvents) document.removeEventListener(type, unlock);
      audio.close();
    };
  }, [world, audio, loop]);

  useEffect(() => { loop.wake(); }, [loop, place, light, table.x, table.y, table.a, table.b]);

  useImperativeHandle(ref, () => {
    // Where an element sits, in plate units; with no element, just below the screen
    const toUnits = (el?: Element | null): Point => {
      const p = plateRef.current!.getBoundingClientRect(), R = p.width / 2;
      const b = el?.getBoundingClientRect() ?? { left: innerWidth / 2, width: 0, top: innerHeight + 40, height: 0 };
      return { x: (b.left + b.width / 2 - p.left - R) / R, y: (b.top + b.height / 2 - p.top - R) / R };
    };
    const until = (done: () => boolean) => new Promise<void>(resolve => { loop.waiters.push({ done, resolve }); loop.wake(); });
    const send = (coins: Coin[], to?: Element | null) => {
      if (!coins.length) return Promise.resolve();
      if (reducedMotion()) { world.remove(coins); loop.wake(); return Promise.resolve(); }
      // Resolve the target once: revealCard scrolls the card into view before takeOut starts, so the
      // fixed point stays valid; stepOut would otherwise read layout for each coin on every substep
      const target = toUnits(to);
      world.sendOut(coins, () => target);
      return until(() => coins.every(c => !world.coins.includes(c)));
    };
    return {
      throwIn(cents, from) {
        const denoms = toCoins(cents);
        if (reducedMotion()) { world.place(denoms); world.compact(); loop.wake(); return Promise.resolve(); }
        const before = new Set(world.coins);
        world.throwIn(denoms, toUnits(from));
        const thrown = world.coins.filter(c => !before.has(c));
        // A coin dropped by sync() counts as done, or the waiter would stay in loop.waiters forever
        return until(() => thrown.every(c => c.state === 'rest' || !world.coins.includes(c))).then(() => { world.compact(); loop.wake(); });
      },
      takeOut: (cents, to) => send(world.takeFromPile(Math.min(cents, world.pileCents())), to),
      clear: (to) => send(world.pile(), to),
      sync(cents, pieces) {
        world.syncTo(cents, pieces);
        loop.wake();
      },
    };
  }, [world, loop]);

  return (
    <>
      <div
        ref={plateRef}
        className="relative rounded-full"
        style={{
          width: size, aspectRatio: '1',
          ['--s' as string]: size,
        }}
      >
        <div aria-hidden="true" className="flat-table absolute inset-0 rounded-full" style={{
          // porcelain with a glaze highlight and two fine blue lines on the rim
          background: 'radial-gradient(circle at 30% 24%, rgba(255,255,255,.95) 0 3%, rgba(255,255,255,0) 18%), radial-gradient(closest-side, #FFFFFF 0 55%, #F2F2EE 66%, #E4E4DE 76%, #FAFAF7 81%, #EDEDE8 87%, #F8F8F5 92%)',
          // Its side (the table is seen in relief), contact shadow under the rim, a soft ambient shadow
          // around it, then the porcelain glaze
          boxShadow: '0 5px 0 #D5D8CC, 0 8px 0 #9BA193, 0 6px 12px rgba(0,0,0,.26), 0 18px 30px -6px rgba(0,0,0,.38), 0 36px 56px -16px rgba(0,0,0,.42), inset 0 0 0 calc(var(--s) * .032) #F8F8F5, inset 0 0 0 calc(var(--s) * .040) #2E4F8F, inset 0 0 0 calc(var(--s) * .049) #F8F8F5, inset 0 0 0 calc(var(--s) * .053) #2E4F8F, inset -8px -12px 22px rgba(0,0,0,.10), inset 8px 10px 18px rgba(255,255,255,.9)',
        }} />
        {/* above the coins' canvas (z 5) */}
        <div className="absolute inset-0 z-[6] pointer-events-none">{children}</div>
      </div>
      {createPortal(<canvas ref={canvasRef} aria-hidden="true" className="coins-canvas fixed inset-0 w-full h-full pointer-events-none z-[5]" />, document.body)}
    </>
  );
}
