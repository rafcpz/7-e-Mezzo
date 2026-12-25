// A player's own phone with the app's cards: the two hands and, in their phase, the keys. It draws the
// public table of the snapshot; the one covered card it knows came to this phone alone. It must not
// import the game store, the coin sounds or the coin plate.
import React, { useEffect, useState } from 'react';
import { PlayingCard } from '../carte/PlayingCard';
import type { Card } from '../carte/deck';
import { canBurn } from '../carte/hand';
import { points } from '../carte/score';
import { skinOf } from '../carte/skin';
import { dealTurn, whoDecides } from '../carte/turn';
import { burnedText, outcomeText, REDDA_OUT, reddaIsOut, stakeText, to, waitingFor } from '../carte/words';
import { haptic } from '../haptics';
import type { ViewPlayer, ViewSnapshot } from '../sync/snapshot';
import type { TableView } from '../sync/tableView';
import { useCardLink } from '../sync/useCardLink';
import { useTurnChime } from '../sync/useTurnChime';
import type { WatchPhase } from '../sync/watchState';
import { BotMark } from './BotMark';
import { Button } from './Button';
import { CardActions } from './CardActions';
import { CardBet, type FirstMove } from './CardBet';
import { CardRow } from './CardRow';
import { HandPoints } from './HandPoints';
import { useSettled } from './useSettled';

interface Props {
  roomId: string;
  snapshot: ViewSnapshot;
  table: TableView; // the snapshot's
  me: ViewPlayer;
  phase: WatchPhase;
  chime: boolean;
  skin: string;
}

export const CardPlay: React.FC<Props> = ({ roomId, snapshot, table, me, phase, chime, skin: skinId }) => {
  const link = useCardLink(roomId, me.id, table.step);
  const settled = useSettled(table.step);
  const skin = skinOf(skinId);
  const nameOf = (id: string | null) => snapshot.players.find(p => p.id === id)?.name ?? '';

  const open = table.phase === 'bet' || table.phase === 'challenger' || table.phase === 'dealer';
  const decider = whoDecides(table);
  const myTurn = decider === me.id;
  const over = phase === 'ended' || phase === 'newer';
  // The dealer's phase rings too: their phone may have been lying on the table all along
  const myDeal = dealTurn(
    { roundActive: snapshot.roundActive, dealerId: snapshot.dealerId, giro: snapshot.giro, anyPlayed: snapshot.players.some(p => p.played) },
    { id: table.handId, phase: table.phase, dealerId: table.dealerId, challengerPoints: table.challengerPoints },
    me.id,
  );
  useTurnChime(over ? null : myTurn ? `${table.handId}:${table.phase === 'dealer'}` : myDeal, chime);

  // A 4 just burned is no longer theirs: where another takes its place, that is empty until it arrives
  const gone = [...table.burned.challenger, ...table.burned.dealer];
  const myCard = link.card && link.card.playerId === me.id && link.card.handId === table.handId && !gone.includes(link.card.card) ? link.card.card : null;

  // The bet and the first move are one tap here and two moves on the way: the second one goes as soon as the
  // table shows the first. Should this phone go away in between, «Carta» and «Sto» are still there.
  const [followUp, setFollowUp] = useState<{ handId: string | null; step: number; move: FirstMove } | null>(null);
  useEffect(() => {
    // Still betting on another step: that bet never arrived, and something else did (a 4 burned)
    if (!followUp || (followUp.step === table.step && table.phase === 'bet')) return;
    setFollowUp(null);
    if (followUp.handId === table.handId && table.phase === 'challenger' && table.challenger.length === 1) link.play(followUp.move);
  }, [followUp, table.step]);

  // This phone is its player's alone: the key is there whenever they have a 4
  const mineToPlay = table.phase === 'dealer' ? table.dealer : table.challenger.map(card => card ?? myCard);
  const onBurn = snapshot.burnFours && canBurn(mineToPlay) ? () => { link.play('burn'); } : undefined;

  const side = (who: 'dealer' | 'challenger') => {
    const id = who === 'dealer' ? table.dealerId : table.challengerId;
    const mine = id === me.id;
    const covered = table[who].length > 0 && table[who][0] === null;
    const secret = mine && covered && myCard !== null;
    const cards = secret ? [myCard, ...table[who].slice(1)] : table[who];
    const total = secret ? points(cards as Card[]) : table[`${who}Points`];
    return (
      <section
        role="group"
        aria-label={mine ? 'Le tue carte' : `Carte di ${nameOf(id) || (who === 'dealer' ? 'chi fa la matta' : 'chi gioca')}`}
        className={`card-panel min-w-0 rounded-2xl bg-felt-deep ${decider !== null && decider === id ? 'inset-shadow-outline-gold' : ''}`}
      >
        <div className="mb-1 flex h-7 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-display text-xl leading-tight font-bold text-white">
            {mine ? 'Tu' : nameOf(id) || '—'}
            {snapshot.players.find(p => p.id === id)?.bot && <BotMark className="ml-1 text-felt-text" />}
          </h2>
          {total !== null ? <HandPoints half={total} /> : who === 'dealer' && <span className="shrink-0 text-body font-semibold text-felt-text">matta</span>}
        </div>
        <CardRow
          cards={cards}
          handId={table.handId}
          skin={skin}
          width="var(--hand-card)"
          gap={-14}
          bare={who === 'challenger' ? table.phase === 'challenger' : table.burned.dealer.length > 0}
          // Never turned over: its owner has seen it from the start
          cover={mine && cards[0] && <PlayingCard card={cards[0]} skin={skin} />}
        />
        {mine && (
          <p className="mt-1 min-h-[18px] text-note leading-[18px] text-felt-text">
            {secret ? (cards.length > 1 ? 'La prima la vedi solo tu' : 'La vedi solo tu') : covered ? 'La tua carta sta arrivando' : ''}
          </p>
        )}
      </section>
    );
  };
  // The bet is made looking at the own card alone: the keys need the room
  const betting = myTurn && table.phase === 'bet' && !over;
  const said = table.phase === 'done'
    ? outcomeText(table, nameOf, me.id)
    : open
      ? myTurn
        ? betting ? '' : 'Tocca a te!' // the heading of the bet says it
        : table.missing.includes(decider ?? '')
          ? `Il telefono di ${nameOf(decider)} non è collegato`
          : `${nameOf(decider)} sta decidendo`
      : table.voided ? 'Mano annullata' : '';

  const stake = open ? stakeText(table, snapshot.pot, nameOf, me.id) : '';
  const more = open ? burnedText(table, nameOf, me.id) : reddaIsOut(table) ? REDDA_OUT : '';

  // The next hand: also while the last one is still on show
  const next = !open ? snapshot.challengerId : null;
  const dealing = !!next && snapshot.dealerId === me.id;
  const missing = next ? [snapshot.dealerId, next].filter((id): id is string => !!id && table.missing.includes(id)) : [];
  const passed = !open && !next;
  const limit = snapshot.giriPerDealer;
  const off = !settled || link.pending || (followUp !== null && !link.noAnswer) || link.host === false || phase !== 'live';

  const news = over
    ? null
    : phase === 'offline'
      ? 'Sei senza connessione: aspetta che torni'
      : link.host === false
        ? 'Il telefono al centro non è collegato'
        : link.noAnswer
          ? 'Nessuna risposta dal telefono al centro: riprova'
          : null;

  return (
    <div data-cards-move="auto" className="card-play">
      {!betting && (
        <div className="grid min-w-0 grid-cols-2 gap-2.5">
          {side('challenger')}
          {side('dealer')}
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-2.5">
        <div className={said ? 'text-center' : 'sr-only'}>
          <p role="status" data-testid="card-status" className="font-display text-2xl leading-tight font-bold text-white">{said}</p>
          {stake && <p className="mt-1 text-base">{stake}</p>}
          {more && <p className="text-body text-felt-text">{more}</p>}
        </div>
        {news && <p role="alert" className="rounded-xl bg-black/30 px-3 py-2 text-center text-sm font-semibold text-loss">{news}</p>}
        {betting ? (
          <CardBet
            key={table.handId}
            card={<PlayingCard card={myCard} skin={skin} />}
            hint={myCard ? undefined : 'La tua carta sta arrivando'}
            ante={snapshot.ante}
            pot={snapshot.pot}
            allInDisabled={!snapshot.allInAllowed}
            sound
            disabled={off}
            onBurn={onBurn}
            onPlay={(cents, move) => { setFollowUp({ handId: table.handId, step: table.step, move }); link.play('bet', cents); }}
          />
        ) : !over && myTurn && (
          <CardActions sound disabled={off} onCard={() => link.play('card')} onStand={() => link.play('stand')} onBurn={onBurn} />
        )}
        {!over && next && (
          <div className="flex flex-col gap-2 text-center text-body text-felt-text">
            {snapshot.players.find(p => p.id === snapshot.dealerId)?.bot && missing.length === 0 && <p>La matta dà le carte da sola</p>}
            {!dealing && <p>{next === me.id ? 'Adesso tocca a te' : `Adesso tocca ${to(nameOf(next))}`}</p>}
            {missing.length > 0 && <p className="font-semibold text-white">{waitingFor(missing.map(nameOf))}</p>}
            {dealing && (
              <>
                {limit !== null && snapshot.giro > limit && <p>{limit}° giro finito: il banco si chiude dal telefono al centro.</p>}
                <Button size="lg" className="w-full" disabled={off || missing.length > 0} onClick={() => { haptic(14, true); link.play('deal'); }}>
                  Dai le carte {to(nameOf(next))}
                </Button>
              </>
            )}
          </div>
        )}
        {!over && passed && !snapshot.ended && (
          <p className="text-center text-body text-felt-text">
            {table.phase === 'done' && snapshot.dealerId !== table.dealerId
              ? `La matta passa ${to(nameOf(snapshot.dealerId))}: si raccolgono le imposte dal telefono al centro.`
              : 'Si raccolgono le imposte dal telefono al centro.'}
          </p>
        )}
      </div>
    </div>
  );
};

export default CardPlay;
