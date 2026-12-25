// The central phone with the app's cards: the two hands below the table, in the place of the keypad.
// It draws the public view of the hand, the same everybody gets: the only covered card it can show is
// the one of the player this phone is, and only while that player keeps it pressed.
import React, { useEffect, useState } from 'react';
import type { GameState, Player } from '../types';
import type { Card } from '../carte/deck';
import { canBurn, type CardsState } from '../carte/hand';
import type { GameStore } from '../gameStore';
import { PlayingCard } from '../carte/PlayingCard';
import { points } from '../carte/score';
import { skinOf, type CardSkin } from '../carte/skin';
import { whoDecides } from '../carte/turn';
import { burnedText, outcomeText, REDDA_OUT, reddaIsOut, stakeText, to, waitingFor } from '../carte/words';
import { giroLimitReached, isAllInAllowed } from '../gameState';
import { haptic } from '../haptics';
import type { MoveKind } from '../sync/cardMove';
import type { HostStatus } from '../sync/hostSync';
import { buildTable } from '../sync/tableView';
import { AnteControls } from './HandControls';
import { BotMark } from './BotMark';
import { burnKeyAt } from './BurnKey';
import { Button } from './Button';
import { CardActions } from './CardActions';
import { CardBet } from './CardBet';
import { useBots } from './useBots';
import { useSettled } from './useSettled';
import { CardRow } from './CardRow';
import { HandPoints } from './HandPoints';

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
  onSkip: (playerId: string) => void;
  onCollect: () => void;
  onCloseBank: () => void;
  onSeatChanges: () => void;
}

/**
 * The own covered card: a back, and the face only for as long as it is held down. Let go on «Brucia il 4», it
 * burns; from the keyboard, where one cannot reach that key and hold, it is «B».
 */
const Peek: React.FC<{
  card: Card;
  skin: CardSkin;
  held: boolean;
  onHold: (held: boolean) => void;
  fours: boolean; // the table burns the 4s: said with any card
  onBurn?: () => void; // this is one, and it can go now
}> = ({ card, skin, held, onHold, fours, onBurn }) => (
  <button
    type="button"
    aria-label={held ? undefined : `La tua carta coperta: tieni premuto per guardarla${fours ? '. Se è un 4, B per bruciarlo' : ''}`}
    className="card-peek block w-full"
    onPointerDown={e => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onHold(true);
    }}
    onPointerUp={e => {
      burnKeyAt(e.clientX, e.clientY)?.click();
      onHold(false);
    }}
    onPointerCancel={() => onHold(false)}
    onLostPointerCapture={() => onHold(false)}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={e => {
      if (e.key.toLowerCase() === 'b' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) return onBurn?.();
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

export const CardTable: React.FC<Props> = ({ store, challengerNow, alone: single, game, cards, challengerId, me, sharing, missing, refused, message, skin: skinId, sound, moves, onShare, onPlay, onSkip, onCollect, onCloseBank, onSeatChanges }) => {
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
  // The bet is made looking at the own card alone: the keys need the room
  const betting = mine && view.phase === 'bet';

  // This screen is under everybody's eyes: a covered 4 brings its key only while the card itself is in view
  const held = heldStep === cards.step;
  const burn = () => { if (me) onPlay(me.id, 'burn'); };
  const fours = mine && game.rules.burnFours === true;
  const onBurn = fours && canBurn(
    view.phase === 'dealer' ? view.dealer : single || held ? cards.hand!.challenger : view.challenger,
  ) ? burn : undefined;

  const ownCard = (card: Card) => single
    ? <PlayingCard card={card} skin={skin} />
    : <Peek card={card} skin={skin} held={held} onHold={is => setHeldStep(is ? cards.step : null)} fours={fours} onBurn={fours && settled && canBurn([card]) ? burn : undefined} />;

  const side = (who: 'dealer' | 'challenger') => {
    const id = who === 'dealer' ? view.dealerId : view.challengerId;
    const shown = view[who];
    const own = me !== null && id === me.id && cards.hand && shown[0] === null ? cards.hand[who] : null;
    const total = own !== null && (single || held) ? points(own) : view[`${who}Points`];
    return (
      <div
        role="group"
        aria-label={`Carte di ${nameOf(id) || (who === 'dealer' ? 'chi fa la matta' : 'chi gioca')}`}
        className={`card-panel min-w-0 rounded-2xl bg-felt-deep ${decider !== null && decider === id ? 'inset-shadow-outline-gold' : ''}`}
      >
        <div className="mb-1 flex h-7 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-display text-xl leading-tight font-bold text-white">
            {single && me !== null && id === me.id ? 'Tu' : nameOf(id) || '—'}{playerOf(id)?.bot && !single && <BotMark className="ml-1 text-felt-text" />}
          </h2>
          {total !== null ? <HandPoints half={total} />
            : own ? <span className="shrink-0 text-note text-felt-text">tieni premuto</span>
            : who === 'dealer' && <span className="shrink-0 text-body font-semibold text-felt-text">matta</span>}
        </div>
        <CardRow cards={shown} handId={view.handId} skin={skin} width="var(--hand-card)" gap={-14} bare={who === 'challenger' ? view.phase === 'challenger' : view.burned.dealer.length > 0} cover={own && ownCard(own[0])} />
      </div>
    );
  };

  const said = view.phase === 'done'
    ? outcomeText(view, nameOf, me?.id ?? null)
    : open
      ? decider !== null && missing?.includes(decider)
        ? `Il telefono di ${nameOf(decider)} non è collegato`
        : mine ? (betting ? '' : 'Tocca a te!') : `${nameOf(decider)} sta decidendo`
      : view.voided ? 'Mano annullata' : '';
  const stake = open ? stakeText(view, game.pot, nameOf, me?.id ?? null) : '';
  const more = open ? burnedText(view, nameOf, me?.id ?? null) : reddaIsOut(view) ? REDDA_OUT : '';

  // One of the app's players has the bank: it deals, and passes it on, by itself. After «Annulla» it waits
  const botBank = playerOf(game.currentDealerId)?.bot === true && !bots.held;
  // The bank is on another connected phone, or the app's: that is who deals, and here it is only a way out
  const theirs = !open && game.roundActive && connected && game.currentDealerId !== me?.id && !missing?.includes(game.currentDealerId ?? '') && !bots.held;
  const limitReached = game.roundActive && !botBank && giroLimitReached(game);
  const dealButton = (look: Pick<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) => (
    <Button {...look} disabled={!settled || !connected || !challengerId || nextMissing.length > 0} onClick={() => { haptic(14, sound); onPlay(game.currentDealerId ?? '', 'deal'); }}>
      {theirs ? 'Dai tu le carte' : `Dai le carte ${to(nameOf(challengerId))}`}
    </Button>
  );

  // Between two banks, with no hand to show, the antes stand alone as with a real deck
  const antesOnly = !game.roundActive && view.phase === 'deal';

  let actions: React.ReactNode;
  if (open) {
    actions = (
      <>
        {unshared ? <ShareAgain onShare={onShare} /> : mine && !betting && (
          <CardActions
            sound={sound}
            disabled={!settled}
            onCard={() => onPlay(me.id, 'card')}
            onStand={() => onPlay(me.id, 'stand')}
            onBurn={onBurn}
          />
        )}
      </>
    );
  } else if (!game.roundActive) {
    actions = <AnteControls message={message} meId={me?.id ?? null} bare={!antesOnly} disabled={!settled} game={game} sound={sound} onCollect={onCollect} onSeatChanges={onSeatChanges} />;
  } else {
    actions = (
      <>
        {limitReached && (
          <Button className="w-full flex-col" disabled={!settled} onClick={() => { haptic(6, sound); onCloseBank(); }}>
            Chiudi banco e passa la matta
            <small className="block text-xs leading-tight font-semibold opacity-80">{game.rules.giriPerDealer}° giro finito</small>
          </Button>
        )}
        {unshared ? <ShareAgain onShare={onShare} /> : !bots.closing && dealButton(
          theirs ? { variant: 'secondary', size: 'pill', className: 'self-center' }
          : limitReached ? { variant: 'secondary', className: 'w-full' }
          : { size: 'lg', className: 'w-full' })}
        <div className="flex flex-wrap items-center justify-center gap-x-2">
          {missing?.includes(challengerId) && (
            <Button variant="quiet" disabled={!settled} onClick={() => { haptic(6, sound); onSkip(challengerId); }}>
              Salta {nameOf(challengerId)} per questo giro
            </Button>
          )}
          {!limitReached && !botBank && (
            <Button variant="quiet" disabled={!settled} onClick={() => { haptic(6, sound); onCloseBank(); }}>Chiudi banco e passa la matta</Button>
          )}
        </div>
      </>
    );
  }

  return (
    <div data-cards-move={moves || undefined} className="hand-controls card-controls mt-auto flex flex-col">
      {refused && (
        <p role="alert" className="rounded-xl bg-black/30 px-3 py-2 text-center text-sm font-semibold text-loss">
          Non riesco a dare le carte: le regole di Firebase vanno aggiornate.
        </p>
      )}
      {(sharing === 'offline' || sharing === 'error') && (
        <p className="text-center text-sm text-felt-text">Gli altri telefoni non si aggiornano: controlla la connessione.</p>
      )}
      {betting ? (
        <CardBet
          key={view.handId}
          card={ownCard(cards.hand!.challenger[0])}
          hint={single ? undefined : 'Tieni premuto per guardarla'}
          burnHint={single ? undefined : 'Scivola sul tasto per bruciarlo'}
          onBurn={onBurn}
          ante={game.ante}
          pot={game.pot}
          allInDisabled={!isAllInAllowed(game)}
          sound={sound}
          disabled={!settled}
          onPlay={(cents, move) => { if (onPlay(me.id, 'bet', cents)) onPlay(me.id, move); }}
        />
      ) : !antesOnly && (
        <div className="grid grid-cols-2 gap-2.5">
          {side('challenger')}
          {side('dealer')}
        </div>
      )}
      <div className={antesOnly || betting ? 'sr-only' : 'text-center'}>
        <p role="status" data-testid="card-status" className={said ? 'font-display text-2xl leading-tight font-bold text-white' : undefined}>{said}</p>
        {message && !antesOnly
          ? <p role="status" className="mx-auto w-fit max-w-full rounded-lg bg-black/60 px-2 text-sm leading-5 text-white truncate">{message}</p>
          : stake
          ? <p className={`text-base ${more ? '' : 'mt-1'}`}>{stake}</p>
          : !open && game.roundActive && nextMissing.length > 0
          ? <p className="text-body font-semibold text-white">{waitingFor(nextMissing.map(nameOf))}</p>
          : theirs && (
            <p className="text-lead font-semibold text-white">
              {!botBank ? `Aspettiamo che ${nameOf(game.currentDealerId)} dia le carte` : `${nameOf(game.currentDealerId)} ${bots.closing ? 'passa la matta' : 'sta per dare le carte'}`}
            </p>
          )}
        {/* Small enough for the room of the keys: the table must not change size */}
        {more && <p className="text-note leading-4 text-felt-text">{more}</p>}
      </div>
      {actions}
    </div>
  );
};

const ShareAgain: React.FC<{ onShare: () => void }> = ({ onShare }) => (
  <>
    <p className="text-center text-body text-felt-text">Ognuno vede la sua carta sul proprio telefono: per giocare bisogna condividere la partita.</p>
    <Button size="lg" className="w-full" onClick={onShare}>Condividi la partita</Button>
  </>
);

export default CardTable;
