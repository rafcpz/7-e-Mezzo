// The plate with its coins. React draws the plate and whatever goes on it (the pot amount);
// the coins live outside React: physics in CoinWorld, painted on a canvas over the page,
// so a moving coin never re-renders a component. The loop sleeps when every coin is still.
import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { CoinWorld, toCoins, drawableCents, type Coin, type Point } from './coinPhysics';
import { drawCoin, paintCoins, type PlateGeom } from './coinArt';
import { CoinSound } from './coinSound';

export interface CoinPlateHandle {
  /** Throw an amount into the plate from an element (a player's card), in real coins. */
  throwIn(cents: number, from?: Element | null): Promise<void>;
  /** Take an amount out of the plate, making change if needed, and send it to an element. */
  takeOut(cents: number, to?: Element | null): Promise<void>;
  /** Send every coin in the plate to an element (the dealer closing the bank). */
  clear(to?: Element | null): Promise<void>;
  /** Make the plate hold exactly this amount, with no flight (undo, resuming a saved game). */
  sync(cents: number): void;
}

interface Props {
  ref?: Ref<CoinPlateHandle>;
  sound?: boolean;
  /** 'auto' follows the system's reduced-motion setting; 'full' animates anyway. */
  motion?: 'auto' | 'full';
  size?: string;            // CSS width of the plate
  children?: ReactNode;     // drawn above the coins, e.g. the pot amount
}

export const systemReducesMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function CoinPlate({ ref, sound = true, motion = 'auto', size = 'min(74vw, 300px)', children }: Props) {
  const plateRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const world = useRef(new CoinWorld()).current;
  const audio = useRef(new CoinSound()).current;
  const loop = useRef<{ wake: () => void; waiters: { done: () => boolean; resolve: () => void }[] }>({ wake: () => {}, waiters: [] }).current;

  audio.enabled = sound;
  const motionRef = useRef(motion); motionRef.current = motion;
  const reducedMotion = () => motionRef.current === 'auto' && systemReducesMotion();

  useEffect(() => {
    const canvas = canvasRef.current!, g = canvas.getContext('2d')!;
    let dpr = 1, last = 0, idleSince = 0, alive = true, running = false;
    const geom = (): PlateGeom => { const r = plateRef.current!.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width / 2 }; };
    const resize = () => { dpr = Math.min(3, devicePixelRatio || 1); canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; loop.wake(); };
    const frame = (t: number) => {
      if (!alive) return;
      const dt = Math.min(.033, last ? (t - last) / 1000 : 1 / 60); last = t;
      for (let i = 0; i < 2; i++) world.step(dt / 2, i => audio.play(i));
      const P = geom();
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
      const rest = world.coins.filter(c => c.state === 'rest').sort((a, b) => a.layer - b.layer);
      const flying = world.coins.filter(c => c.state === 'air' || c.state === 'out').sort((a, b) => a.z - b.z);
      for (const c of [...rest, ...flying]) drawCoin(g, c, P);
      loop.waiters = loop.waiters.filter(w => (w.done() ? (w.resolve(), false) : true));
      if (!world.isIdle()) idleSince = t; else if (!idleSince) idleSince = t;
      if (t - idleSince < 300) requestAnimationFrame(frame); else { running = false; last = 0; }
    };
    loop.wake = () => { idleSince = 0; if (alive && !running) { running = true; requestAnimationFrame(frame); } };
    paintCoins().then(resize);
    const ro = new ResizeObserver(() => loop.wake()); ro.observe(plateRef.current!);
    const unlock = () => audio.unlock();
    addEventListener('resize', resize); addEventListener('scroll', loop.wake, { passive: true, capture: true });
    document.addEventListener('pointerdown', unlock);
    return () => { alive = false; ro.disconnect(); removeEventListener('resize', resize); removeEventListener('scroll', loop.wake, { capture: true }); document.removeEventListener('pointerdown', unlock); };
  }, [world, audio, loop]);

  useImperativeHandle(ref, () => {
    // Where an element sits, in plate units; with no element, just below the screen
    const toUnits = (el?: Element | null): Point => {
      const p = plateRef.current!.getBoundingClientRect(), R = p.width / 2;
      const b = el?.getBoundingClientRect() ?? { left: innerWidth / 2, width: 0, top: innerHeight + 40, height: 0 };
      return { x: (b.left + b.width / 2 - p.left - R) / R, y: (b.top + b.height / 2 - p.top - R) / R };
    };
    const until = (done: () => boolean) => new Promise<void>(resolve => { loop.waiters.push({ done, resolve }); loop.wake(); });
    const send = (coins: Coin[], to?: Element | null) => {
      if (reducedMotion()) { world.remove(coins); loop.wake(); return Promise.resolve(); }
      world.sendOut(coins, () => toUnits(to));
      return until(() => coins.every(c => !world.coins.includes(c)));
    };
    return {
      throwIn(cents, from) {
        const denoms = toCoins(cents);
        if (reducedMotion()) { world.place(denoms); world.compact(); loop.wake(); return Promise.resolve(); }
        const before = new Set(world.coins);
        world.throwIn(denoms, toUnits(from));
        const thrown = world.coins.filter(c => !before.has(c));
        return until(() => thrown.every(c => c.state === 'rest')).then(() => { world.compact(); loop.wake(); });
      },
      takeOut: (cents, to) => send(world.takeFromPile(Math.min(cents, world.pileCents())), to),
      clear: (to) => send(world.pile(), to),
      sync(cents) {
        const diff = drawableCents(cents) - world.pileCents();
        if (diff > 0) world.place(toCoins(diff));
        else if (diff < 0) world.remove(world.takeFromPile(-diff));
        world.compact();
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
          // porcelain with a glaze highlight and two fine blue lines on the rim
          background: 'radial-gradient(circle at 30% 24%, rgba(255,255,255,.95) 0 3%, rgba(255,255,255,0) 18%), radial-gradient(closest-side, #FFFFFF 0 55%, #F2F2EE 66%, #E4E4DE 76%, #FAFAF7 81%, #EDEDE8 87%, #F8F8F5 92%)',
          boxShadow: '0 26px 40px rgba(0,0,0,.5), 0 6px 10px rgba(0,0,0,.35), inset 0 0 0 calc(var(--s) * .032) #F8F8F5, inset 0 0 0 calc(var(--s) * .040) #2E4F8F, inset 0 0 0 calc(var(--s) * .049) #F8F8F5, inset 0 0 0 calc(var(--s) * .053) #2E4F8F, inset -8px -12px 22px rgba(0,0,0,.10), inset 8px 10px 18px rgba(255,255,255,.9)',
          ['--s' as string]: size,
        }}
      >
        {/* above the coins' canvas (z 5) */}
        <div className="absolute inset-0 z-[6] pointer-events-none">{children}</div>
      </div>
      {createPortal(<canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none z-[5]" />, document.body)}
    </>
  );
}
