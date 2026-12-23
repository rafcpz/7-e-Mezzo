// The dealer's screen: the table seen from above and in relief, the plate in the middle and the players
// around it, each in a fixed place in table order. A tap on a seat chooses who plays.
import React, { useId, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Check } from 'lucide-react';
import { Player } from '../types';
import { formatBalance, formatEuro } from '../balances';
import CoinPlate, { type CoinPlateHandle } from '../tavolo/CoinPlate';
import type { Motion, TableLight } from '../settings';
import { SEAT_PAD, balanceSize, tableLayout } from '../tavolo/tableLayout';
import { balanceTone } from './PlayerStrip';
import { BotMark } from './BotMark';

interface Props {
  players: Player[];           // who is seated, in table order
  dealerId: string | null;
  challengerId: string;
  meId?: string | null;        // the player this phone belongs to
  balances: Record<string, number>;
  played: string[];
  picking: boolean;            // a giro is on: a seat chooses who plays
  fixed?: boolean;             // who plays cannot be changed now (the cards are out)
  onPick: (id: string) => void;
  cardRef: (id: string, el: HTMLElement | null) => void;
  plate: Ref<CoinPlateHandle>;
  sound: boolean;
  motion: Motion;
  light: TableLight;
  onGraphics: (on: boolean) => void; // the WebGPU drawing covers the flat one, or no longer
  pot: number;
}

// The box is measured: every child is placed by hand, so none of them gives it its size.
// None of these layers may have a z-index or a transform while holding the plate (see CoinPlate).
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 360, height: 360 });
  useLayoutEffect(() => {
    const box = ref.current!;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = box;
      if (width && height) setSize(s => (s.width === width && s.height === height ? s : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

const oval: React.CSSProperties = { position: 'absolute', borderRadius: '50%' };
const FRAME = 13; // width of the wooden rim

export const PlayTable: React.FC<Props> = ({ players, dealerId, challengerId, meId = null, balances, played, picking, fixed = false, onPick, cardRef, plate, sound, motion, light, onGraphics, pot }) => {
  const [box, { width, height }] = useBoxSize();
  const t = tableLayout(width, height, Math.max(players.length, 2));
  const id = useId();
  const { top, depth } = t;

  return (
    <div ref={box} className="play-table">
      {/* The table: its side below, the wooden rim, the cloth */}
      <div aria-hidden="true" className="flat-table">
        <div style={{ ...oval, ...top, top: top.top + depth, background: 'linear-gradient(#4A2B16, #24140A)', boxShadow: '0 22px 28px rgba(0,0,0,.5)' }} />
        <div style={{ ...oval, ...top, background: 'linear-gradient(160deg, #A8743F, #6B4226 45%, #8A5A30 70%, #4F2F18)', boxShadow: 'inset 0 3px 2px rgba(255,235,200,.55), inset 0 -3px 3px rgba(0,0,0,.45)' }} />
        <div style={{ ...oval, left: top.left + FRAME, top: top.top + FRAME - 1, width: top.width - FRAME * 2, height: top.height - FRAME * 2, background: 'radial-gradient(ellipse at 50% 38%, #2C8A57, #1B6540 55%, #0F4129)', boxShadow: 'inset 0 14px 22px rgba(0,0,0,.55), 0 0 0 1.5px #C9A445' }} />
      </div>

      <div style={{ position: 'absolute', left: t.plate.cx - t.plate.d / 2, top: t.plate.cy - t.plate.d / 2, ['--plate-size' as string]: `${t.plate.d}px` }}>
        <CoinPlate ref={plate} sound={sound} motion={motion} size={`${t.plate.d}px`} place={`${t.plate.cx},${t.plate.cy},${t.plate.d}`}
          table={{ x: top.left + top.width / 2 - t.plate.cx, y: top.top + top.height / 2 - t.plate.cy, a: top.width / 2, b: top.height / 2 }}
          light={light} onGraphics={onGraphics}>
          <div
            data-testid="pot-total"
            aria-live="polite"
            aria-atomic="true"
            className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full font-display font-bold leading-none text-ink tracking-tight tabular-nums"
            style={{
              bottom: 'calc(var(--plate-size) * -0.07)',
              fontSize: 'clamp(18px, calc(var(--plate-size) * 0.13), 29px)',
              padding: 'calc(var(--plate-size) * 0.018) calc(var(--plate-size) * 0.08)',
              // Ivory plaque with a fine gold rim, echoing the porcelain plate
              background: 'linear-gradient(180deg, var(--plaque-top) 0%, var(--plaque-mid) 55%, var(--plaque-low) 100%)',
              boxShadow: '0 0 0 1.5px #C9A445, inset 0 1px 0 rgba(255,255,255,.95), inset 0 -1.5px 2px rgba(120,95,40,.2), 0 5px 12px rgba(0,0,0,.42)',
              textShadow: '0 1px 0 rgba(255,255,255,.75)',
            }}
          >
            {formatEuro(pot)}
          </div>
        </CoinPlate>
      </div>

      <div role="group" aria-label={picking ? 'Chi gioca' : 'Giocatori'} className="absolute inset-0 pointer-events-none">
        {players.map((p, i) => {
          const spot = t.seats[i];
          const dealer = p.id === dealerId;
          const done = played.includes(p.id);
          const me = p.id === meId;
          const pickable = picking && !dealer && !done;
          const turn = pickable && p.id === challengerId;
          const balance = balances[p.id] ?? 0;
          const about = `${id}-${p.id}`;
          // A narrow seat keeps its whole width for the name: the marks move to the corner, and a long
          // name takes a smaller type and, on a tall seat, two lines
          const narrow = spot.w < 100;
          const long = p.name.length > 7 && spot.w < 108;
          const size = long ? (spot.w < 80 ? 'text-[11px]' : 'text-[13px]') : t.compact ? 'text-sm' : 'text-base';
          const marks = (dealer || done || p.bot) && (
            <span className={narrow ? 'absolute -top-2 -right-1 flex items-center gap-0.5' : 'flex shrink-0 items-center gap-0.5'}>
              {p.bot && <BotMark size={narrow ? 14 : 15} className={narrow ? 'rounded-full bg-felt-dark p-px text-felt-text' : ''} />}
              {dealer && <span role="img" aria-label="Mazziere (banco)" className="text-sm leading-none">🃏</span>}
              {done && <Check size={12} className={narrow ? 'rounded-full bg-felt-dark p-px text-win' : 'text-win'} aria-label="già giocato in questo giro" />}
            </span>
          );
          return (
            <button
              key={p.id}
              type="button"
              data-testid="seat"
              ref={el => cardRef(p.id, el)}
              aria-label={p.name}
              aria-describedby={about}
              aria-pressed={pickable ? turn : undefined}
              disabled={!pickable || fixed}
              onClick={() => onPick(p.id)}
              className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-xl leading-tight disabled:cursor-default ${
                turn
                  ? 'bg-gold text-ink shadow-[0_4px_0_#8A6C22,0_10px_14px_rgba(0,0,0,.5),0_0_18px_rgba(255,214,120,.75),inset_0_2px_0_rgba(255,255,255,.6)]'
                  : dealer
                    ? 'bg-felt-dark text-white shadow-[0_4px_0_#04130B,0_10px_14px_rgba(0,0,0,.5),inset_0_0_0_1.5px_var(--color-gold)]'
                    : 'bg-felt-dark text-white shadow-[0_4px_0_#04130B,0_10px_14px_rgba(0,0,0,.5),inset_0_1px_0_rgba(255,255,255,.22)]'
              }`}
              style={{ left: spot.x - spot.w / 2, top: spot.y - t.seatH / 2, width: spot.w, height: t.seatH, paddingInline: SEAT_PAD }}
            >
              {me && (
                <span data-testid="my-seat" aria-hidden="true" className="absolute -top-1.5 -left-0.5 rounded-full bg-porcelain px-1.5 text-[10px] font-bold uppercase leading-[15px] text-ink shadow-[0_1px_3px_rgba(0,0,0,.5)]">tu</span>
              )}
              <span className="flex max-w-full items-center gap-0.5">
                <span className={`min-w-0 font-display font-semibold leading-[1.05] ${t.compact ? 'truncate' : 'line-clamp-2 break-words text-center'} ${size}`}>{p.name}</span>
                {marks}
              </span>
              <span
                data-testid="seat-balance"
                style={{ fontSize: balanceSize(formatBalance(balance), spot.w, t.compact) }}
                className={`max-w-full truncate leading-[1.15] tabular-nums ${turn ? 'font-bold' : balanceTone(balance)}`}
              >
                {formatBalance(balance)}
              </span>
              <span id={about} className="sr-only">
                {me && 'sei tu, '}{p.bot && "giocatore dell'app, "}saldo {formatBalance(balance)}{dealer && ', mazziere'}{done && ', ha già giocato in questo giro'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
