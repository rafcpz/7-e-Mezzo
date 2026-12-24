// The table seen from above and in relief, the plate in the middle and the players around it, each in a fixed
// place in table order. On the dealer's screen a tap on a seat chooses who plays; on a player's phone
// (WatchTable) it is only to be looked at.
import React, { useId, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Check } from 'lucide-react';
import { Player } from '../types';
import { formatBalance, formatEuro } from '../balances';
import CoinPlate, { type CoinPlateHandle } from '../tavolo/CoinPlate';
import type { Motion, TableLight } from '../settings';
import { SEAT_PAD, balanceSize, tableLayout } from '../tavolo/tableLayout';
import { BotMark } from './BotMark';

interface Props {
  players: Player[];           // who is seated, in table order
  dealerId: string | null;
  challengerId: string;
  meId?: string | null;        // the player this phone belongs to
  asYou?: boolean;             // nobody else looks at this screen: that player's seat just says «Tu»
  alone?: boolean;             // all the others are the app's: no need to mark each of them
  balances: Record<string, number>;
  played: string[];
  picking: boolean;            // a giro is on: one of them plays
  fixed?: boolean;             // who plays cannot be changed now (the cards are out)
  onPick?: (id: string) => void; // without it the seats are not buttons
  cardRef: (id: string, el: HTMLElement | null) => void;
  plate: Ref<CoinPlateHandle>;
  sound: boolean;
  motion: Motion;
  light: TableLight;
  onGraphics: (on: boolean) => void; // the WebGPU drawing covers the flat one, or no longer
  pot: number;
  shift?: number;              // changes when something outside moves the table on the page: the coins follow it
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

export const PlayTable: React.FC<Props> = ({ players, dealerId, challengerId, meId = null, asYou = false, alone = false, balances, played, picking, fixed = false, onPick, cardRef, plate, sound, motion, light, onGraphics, pot, shift = 0 }) => {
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
        <div style={{ ...oval, left: top.left + FRAME, top: top.top + FRAME - 1, width: top.width - FRAME * 2, height: top.height - FRAME * 2, background: 'radial-gradient(ellipse at 50% 38%, #2C8A57, #1B6540 55%, #0F4129)', boxShadow: 'inset 0 14px 22px rgba(0,0,0,.55), 0 0 0 1.5px var(--color-gold)' }} />
      </div>

      <div style={{ position: 'absolute', left: t.plate.cx - t.plate.d / 2, top: t.plate.cy - t.plate.d / 2, ['--plate-size' as string]: `${t.plate.d}px` }}>
        <CoinPlate ref={plate} sound={sound} motion={motion} size={`${t.plate.d}px`} place={`${t.plate.cx},${t.plate.cy},${t.plate.d},${shift}`}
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
              boxShadow: '0 0 0 1.5px var(--color-gold), inset 0 1px 0 rgba(255,255,255,.95), inset 0 -1.5px 2px rgba(120,95,40,.2), 0 5px 12px rgba(0,0,0,.42)',
              textShadow: '0 1px 0 rgba(255,255,255,.75)',
            }}
          >
            {formatEuro(pot)}
          </div>
        </CoinPlate>
      </div>

      <div role="group" aria-label={picking && onPick ? 'Chi gioca' : 'Giocatori'} className="absolute inset-0 pointer-events-none">
        {players.map((p, i) => {
          const spot = t.seats[i];
          const dealer = p.id === dealerId;
          const done = played.includes(p.id);
          const me = p.id === meId;
          const pickable = picking && !dealer && !done;
          const turn = pickable && p.id === challengerId;
          const name = me && asYou ? 'Tu' : p.name;
          const bot = p.bot && !alone;
          const balance = balances[p.id] ?? 0;
          const about = `${id}-${p.id}`;
          // Where there is room, a word over the seat says what it is; elsewhere the marks go to its corner
          const tag = [me && !asYou && 'tu', dealer && 'mazziere', done && 'ha giocato'].filter(Boolean).join(' · ');
          // A long name takes a smaller type and, on a tall seat, two lines
          const narrow = spot.w < 100;
          const long = name.length > 7 && spot.w < 108;
          const size = long ? (spot.w < 80 ? 'text-tag' : 'text-note') : t.compact ? 'text-sm' : 'text-lg';
          const Seat = onPick ? 'button' : 'div';
          const content = (
            <>
              {t.tagH > 0 && tag && (
                <span
                  data-testid={me && !asYou ? 'my-seat' : undefined}
                  aria-hidden="true"
                  className={`absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-felt-dark px-2 text-xs font-bold text-gold-text ring-1 ring-gold ${t.tagH < 14 ? '-mb-1 leading-[14px]' : '-mb-1 leading-4'}`}
                >
                  {tag}
                </span>
              )}
              {t.tagH === 0 && me && !asYou && (
                <span data-testid="my-seat" aria-hidden="true" className="absolute -top-2 -left-1 rounded-full bg-porcelain px-1.5 text-tag font-bold uppercase leading-[15px] text-ink shadow-tag">tu</span>
              )}
              {(t.tagH === 0 && (dealer || done) || (bot && narrow)) && (
                <span className={`absolute -right-1 flex items-center gap-0.5 ${t.tagH === 0 ? '-top-2' : '-bottom-1.5'}`}>
                  {bot && narrow && <BotMark size={14} className="rounded-full bg-felt-dark p-px text-felt-text" />}
                  {t.tagH === 0 && dealer && <span aria-hidden="true" className="text-sm leading-none">🃏</span>}
                  {t.tagH === 0 && done && <Check size={12} className="rounded-full bg-felt-dark p-px text-win" aria-hidden="true" />}
                </span>
              )}
              <span className="flex max-w-full items-center gap-0.5">
                <span className={`min-w-0 font-display font-semibold leading-[1.05] ${t.compact ? 'truncate' : 'line-clamp-2 break-words text-center'} ${size}`}>{name}</span>
                {bot && !narrow && <BotMark />}
              </span>
              <span
                data-testid="seat-balance"
                style={{ fontSize: balanceSize(formatBalance(balance), spot.w, t.compact) }}
                className="max-w-full truncate leading-[1.15] font-medium tabular-nums"
              >
                {formatBalance(balance)}
              </span>
              <span id={about} className="sr-only">
                {me && 'sei tu, '}{p.bot && "giocatore dell'app, "}saldo {formatBalance(balance)}{dealer && ', mazziere'}{done && ', ha già giocato in questo giro'}{!onPick && turn && ', sta giocando'}
              </span>
            </>
          );
          return (
            <Seat
              key={p.id}
              data-testid="seat"
              ref={(el: HTMLElement | null) => cardRef(p.id, el)}
              data-turn={turn || undefined}
              {...(onPick ? {
                type: 'button' as const,
                'aria-label': p.name,
                'aria-describedby': about,
                'aria-pressed': pickable ? turn : undefined,
                disabled: !pickable || fixed,
                onClick: () => onPick(p.id),
              } : {})}
              className={`absolute flex flex-col items-center justify-center rounded-xl leading-tight ${onPick ? 'pointer-events-auto disabled:cursor-default' : ''} ${
                turn
                  ? 'bg-gold text-ink shadow-seat-turn inset-shadow-edge-bright'
                  : dealer
                    ? 'bg-felt-dark text-white shadow-seat inset-shadow-outline-gold'
                    : 'bg-felt-dark text-white shadow-seat inset-shadow-edge'
              }`}
              style={{ left: spot.x - spot.w / 2, top: spot.y - t.seatH / 2, width: spot.w, height: t.seatH, paddingInline: SEAT_PAD, paddingTop: t.compact && t.tagH > 0 && tag ? 5 : 0 }}
            >
              {content}
            </Seat>
          );
        })}
      </div>
    </div>
  );
};
