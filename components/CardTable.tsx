// The central phone with the app's cards: the two hands below the table, in the place of the keypad.
// It draws the public view of the hand, the same everybody gets: the only covered card it can show is
// the one of the player this phone is, and only while that player keeps it pressed.
import React, { useEffect, useRef, useState } from 'react';
import type { GameState, Player } from '../types';
import type { Card } from '../carte/deck';
import type { CardsState } from '../carte/hand';
import type { GameStore } from '../gameStore';
import { PlayingCard } from '../carte/PlayingCard';
import { points } from '../carte/score';
import { skinOf, type CardSkin } from '../carte/skin';
import { whoDecides } from '../carte/turn';
import { cardsLeft, outcomeText, sum, to, waitingFor } from '../carte/words';
import { formatEuro } from '../balances';
import { giroLimitReached, isAllInAllowed } from '../gameState';
import { haptic } from '../haptics';
import type { MoveKind } from '../sync/cardMove';
import type { HostStatus } from '../sync/hostSync';
import { buildTable } from '../sync/tableView';
import { AnteControls } from './HandControls';
import { BotMark } from './BotMark';
import { CardActions } from './CardActions';
import { useBots } from './useBots';
import { useSettled } from './useSettled';
import { CardRow } from './CardRow';
import { DeckCount } from './DeckCount';

interface Props {
  store: GameStore; // for the app's players, who are moved from here
  challengerNow: () => string; // `challengerId` as it is right now, between two renders too
  alone: boolean; // every other player is the app's: nobody to hide the own card from, or to share with
  game: GameState;
  cards: CardsState;
  challengerId: string;
  me: Player | null; // the player this phone is
  sharing: 'off' | HostStatus;
  missing: string[] | null; // the people with no phone; null while that is not known
  refused: boolean; // the database refuses the cards
  message: string | null; // said for a few seconds: what «Annulla» undid, or that your name is on another phone
  skin: string;
  sound: boolean;
  moves: boolean; // the cards fly, or just appear
  onShare: () => void;
  onPlay: (playerId: string, kind: MoveKind, amountCents?: number) => boolean;
  onVoid: () => void;
  onSkip: (playerId: string) => void;
  onCollect: () => void;
  onCloseBank: () => void;
  onSeatChanges: () => void;
}

const quiet = 'self-center min-h-[44px] px-3 text-sm font-medium text-felt-text underline underline-offset-4 disabled:opacity-50';
const primary = 'w-full min-h-[54px] rounded-2xl bg-porcelain px-3 text-lg font-bold leading-tight text-ink disabled:opacity-40';
const small = 'self-center min-h-[44px] rounded-full px-5 text-[15px] font-semibold text-felt-text shadow-[inset_0_0_0_1.5px_var(--color-felt-soft)] disabled:opacity-40';
const secondary = 'w-full min-h-[48px] rounded-2xl px-3 text-base font-semibold leading-tight text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)] disabled:opacity-40';

/** The own covered card: a back, and the face only for as long as it is held down. */
const Peek: React.FC<{ card: Card; skin: CardSkin; held: boolean; onHold: (held: boolean) => void }> = ({ card, skin, held, onHold }) => (
  <button
    type="button"
    aria-label={held ? undefined : 'La tua carta coperta: tieni premuto per guardarla'}
    className="card-peek block w-full"
    onPointerDown={e => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onHold(true);
    }}
    onPointerUp={() => onHold(false)}
    onPointerCancel={() => onHold(false)}
    onLostPointerCapture={() => onHold(false)}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={e => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      onHold(true);
    }}
    onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') onHold(false); }}
    onBlur={() => onHold(false)}
  >
    <PlayingCard card={held ? card : null} skin={skin} />
  </button>
);

export const CardTable: React.FC<Props> = ({ store, challengerNow, alone: single, game, cards, challengerId, me, sharing, missing, refused, message, skin: skinId, sound, moves, onShare, onPlay, onVoid, onSkip, onCollect, onCloseBank, onSeatChanges }) => {
  const [confirming, setConfirming] = useState<string | null>(null); // the hand it was asked about
  const [heldStep, setHeldStep] = useState<number | null>(null); // the step the own card is being looked at in
  const skin = skinOf(skinId);
  const view = buildTable(cards, game.currentDealerId, challengerId, missing ?? []);
  const playerOf = (id: string | null) => game.players.find(p => p.id === id);
  const nameOf = (id: string | null) => playerOf(id)?.name ?? '';
  const connected = missing !== null;
  const unshared = sharing === 'off' && !connected;
  const bots = useBots(store, challengerNow, challengerId, missing);

  const settled = useSettled(cards.step);

  // The page goes to the background with the card in view: it must not be there when it comes back
  useEffect(() => {
    const hide = () => setHeldStep(null);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const open = view.phase === 'bet' || view.phase === 'challenger' || view.phase === 'dealer';
  const decider = whoDecides(view);
  const mine = me !== null && decider === me.id && connected;
  // A finished hand on show is not the next one: who is waited for is who plays that
  const nextMissing = [game.currentDealerId, challengerId].filter((id): id is string => !!id && !!missing?.includes(id));
  const compact = mine && view.phase === 'bet'; // the keys need the room

  const side = (who: 'dealer' | 'challenger') => {
    const id = who === 'dealer' ? view.dealerId : view.challengerId;
    const shown = view[who];
    const own = me !== null && id === me.id && cards.hand && shown[0] === null ? cards.hand[who] : null;
    const held = own !== null && (single || heldStep === cards.step);
    const total = held ? points(own) : view[`${who}Points`];
    return (
      <div
        role="group"
        aria-label={`Carte di ${nameOf(id) || (who === 'dealer' ? 'chi ha il banco' : 'chi gioca')}`}
        className={`card-panel ${compact ? 'flex items-center gap-2' : ''} min-w-0 rounded-2xl bg-[rgba(9,33,20,.5)] ${decider !== null && decider === id ? 'shadow-[inset_0_0_0_2px_var(--color-gold)]' : ''}`}
      >
        <div className={compact ? 'min-w-0 flex-1' : 'mb-1.5 flex items-baseline justify-between gap-2'}>
          <span className="block min-w-0 truncate font-display text-lg leading-tight text-white">
            {nameOf(id) || '—'}{playerOf(id)?.bot && <BotMark className="ml-1 text-felt-text" />}
          </span>
          <span className={`shrink-0 text-sm font-bold ${who === 'challenger' && view.betCents !== null ? 'text-gold-text tabular-nums' : 'text-felt-text'}`}>
            {who === 'dealer' ? 'banco' : view.betCents !== null ? formatEuro(view.betCents / 100) : ''}
          </span>
        </div>
        <div className={compact ? 'w-9 shrink-0' : undefined}><CardRow
          cards={shown}
          handId={view.handId}
          skin={skin}
          width={compact ? 36 : 58}
          gap={-14}
          cover={own && (single ? <PlayingCard card={own[0]} skin={skin} /> : <Peek card={own[0]} skin={skin} held={held} onHold={is => setHeldStep(is ? cards.step : null)} />)}
        /></div>
        {!compact && <p className={`mt-1.5 min-h-[20px] truncate text-sm font-bold leading-5 ${total !== null && total > 15 ? 'text-loss' : 'text-gold-text'}`}>
          {total !== null ? sum(total) : own ? <span className="text-[13px] font-medium text-felt-text">Tieni premuto</span> : ''}
        </p>}
      </div>
    );
  };

  const said = view.phase === 'done'
    ? outcomeText(view, nameOf, me?.id ?? null)
    : open
      ? decider !== null && missing?.includes(decider)
        ? `Il telefono di ${nameOf(decider)} non è collegato`
        : mine ? '' : `${nameOf(decider)} sta decidendo`
      : view.voided ? 'Mano annullata' : '';

  // One of the app's players has the bank: it deals, and passes it on, by itself. After «Annulla» it waits
  const botBank = playerOf(game.currentDealerId)?.bot === true && !bots.held;
  // The bank is on another connected phone, or the app's: that is who deals, and here it is only a way out
  const theirs = !open && game.roundActive && connected && game.currentDealerId !== me?.id && !missing?.includes(game.currentDealerId ?? '') && !bots.held;
  const limitReached = game.roundActive && !botBank && giroLimitReached(game);
  const dealButton = (className: string) => (
    <button type="button" className={className} disabled={!settled || !connected || !challengerId || nextMissing.length > 0} onClick={() => { haptic(14, sound); onPlay(game.currentDealerId ?? '', 'deal'); }}>
      {theirs ? 'Dai tu le carte' : `Dai le carte ${to(nameOf(challengerId))}`}
    </button>
  );

  // Between two banks, with no hand to show, the antes stand alone as with a real deck
  const alone = !game.roundActive && view.phase === 'deal';

  let actions: React.ReactNode;
  if (open) {
    actions = (
      <>
        {unshared ? <ShareAgain onShare={onShare} /> : mine && (
          <CardActions
            key={view.handId}
            phase={view.phase === 'bet' ? 'bet' : 'cards'}
            ante={game.ante}
            pot={game.pot}
            allInDisabled={!isAllInAllowed(game)}
            sound={sound}
            disabled={!settled}
            onBet={cents => onPlay(me.id, 'bet', cents)}
            onCard={() => onPlay(me.id, 'card')}
            onStand={() => onPlay(me.id, 'stand')}
          />
        )}
        {!compact && <button type="button" className={quiet} onClick={() => setConfirming(view.handId)}>Annulla questa mano</button>}
      </>
    );
  } else if (!game.roundActive) {
    actions = <AnteControls message={alone ? message : null} disabled={!settled} game={game} sound={sound} onCollect={onCollect} onSeatChanges={onSeatChanges} />;
  } else {
    actions = (
      <>
        {limitReached && (
          <button type="button" disabled={!settled} className={primary} onClick={() => { haptic(6, sound); onCloseBank(); }}>
            Chiudi banco e passa il mazzo
            <small className="block text-[12px] font-semibold opacity-80">{game.rules.giriPerDealer}° giro finito</small>
          </button>
        )}
        {unshared ? <ShareAgain onShare={onShare} /> : !bots.closing && dealButton(theirs ? small : limitReached ? secondary : primary)}
        <div className="flex flex-wrap items-center justify-center gap-x-2">
          {missing?.includes(challengerId) && (
            <button type="button" disabled={!settled} className={quiet} onClick={() => { haptic(6, sound); onSkip(challengerId); }}>
              Salta {nameOf(challengerId)} per questo giro
            </button>
          )}
          {!limitReached && !botBank && (
            <button type="button" disabled={!settled} className={quiet} onClick={() => { haptic(6, sound); onCloseBank(); }}>Chiudi banco e passa il mazzo</button>
          )}
        </div>
      </>
    );
  }

  return (
    <div data-cards-move={moves || undefined} className="hand-controls card-controls mt-auto flex flex-col justify-center">
      {refused && (
        <p role="alert" className="rounded-xl bg-black/30 px-3 py-2 text-center text-sm font-semibold text-loss">
          Non riesco a dare le carte: le regole di Firebase vanno aggiornate.
        </p>
      )}
      {(sharing === 'offline' || sharing === 'error') && (
        <p className="text-center text-sm text-felt-text">Gli altri telefoni non si aggiornano: controlla la connessione.</p>
      )}
      {!alone && (
        <div className="grid grid-cols-2 gap-2.5" data-compact={compact || undefined}>
          {side('dealer')}
          {side('challenger')}
        </div>
      )}
      <div className={alone ? 'sr-only' : 'text-center'}>
        <p role="status" data-testid="card-status" className={said ? 'font-display text-[22px] leading-tight text-white' : undefined}>{said}</p>
        {message && !alone
          ? <p role="status" className="mx-auto w-fit max-w-full rounded-lg bg-black/60 px-2 text-xs leading-5 text-white truncate">{message}</p>
          : !open && game.roundActive && nextMissing.length > 0
          ? <p className="text-[15px] font-semibold text-white">{waitingFor(nextMissing.map(nameOf))}</p>
          : theirs
          ? <p className="text-[17px] font-semibold text-white">
              {!botBank ? `Aspettiamo che ${nameOf(game.currentDealerId)} dia le carte` : `${nameOf(game.currentDealerId)} ${bots.closing ? 'passa il mazzo' : 'sta per dare le carte'}`}
            </p>
          : !mine && !alone && <p className="text-sm text-felt-text"><DeckCount left={view.left}>{cardsLeft(view.left)}</DeckCount></p>}
      </div>
      {actions}
      {open && confirming !== null && confirming === view.handId && (
        <VoidDialog onCancel={() => setConfirming(null)} onConfirm={() => { setConfirming(null); onVoid(); }} />
      )}
    </div>
  );
};

const ShareAgain: React.FC<{ onShare: () => void }> = ({ onShare }) => (
  <>
    <p className="text-center text-[15px] text-felt-text">Ognuno vede la sua carta sul proprio telefono: per giocare bisogna condividere la partita.</p>
    <button type="button" className={primary} onClick={onShare}>Condividi la partita</button>
  </>
);

const VoidDialog: React.FC<{ onCancel: () => void; onConfirm: () => void }> = ({ onCancel, onConfirm }) => {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center"
      onClick={onCancel}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="annulla-mano"
        className="w-full max-w-[440px] rounded-t-3xl bg-felt-deep p-5 text-felt-text shadow-2xl sm:rounded-3xl"
        onClick={e => e.stopPropagation()}
      >
        <h3 id="annulla-mano" className="font-display text-xl text-white">Annullare questa mano?</h3>
        <p className="mt-2 text-sm text-felt-soft">Nessun soldo si muove e le carte si danno di nuovo. Tutti leggeranno che la mano è stata annullata.</p>
        <div className="mt-4 flex justify-end gap-3">
          <button ref={first} type="button" onClick={onCancel} className="min-h-[44px] rounded-xl px-4 font-semibold text-felt-soft ring-1 ring-white/20">No, si continua</button>
          <button type="button" onClick={onConfirm} className="min-h-[44px] rounded-xl bg-loss px-4 font-semibold text-ink">Sì, annulla la mano</button>
        </div>
      </div>
    </div>
  );
};

export default CardTable;
