// A player's own phone with the app's cards: the two hands and, in their phase, the keys. It draws the
// public table of the snapshot; the one covered card it knows came to this phone alone. It must not
// import the game store, the coin sounds or the coin plate.
import React from 'react';
import { PlayingCard } from '../carte/PlayingCard';
import type { Card } from '../carte/deck';
import { points } from '../carte/score';
import { skinOf } from '../carte/skin';
import { whoDecides } from '../carte/turn';
import { outcomeText, sum, to, waitingFor } from '../carte/words';
import { formatBalance, formatEuro } from '../balances';
import { haptic } from '../haptics';
import { loadSettings } from '../settings';
import type { ViewPlayer, ViewSnapshot } from '../sync/snapshot';
import type { TableView } from '../sync/tableView';
import { useCardLink } from '../sync/useCardLink';
import { useTurnChime } from '../sync/useTurnChime';
import type { WatchPhase } from '../sync/watchState';
import { BotMark } from './BotMark';
import { CardActions } from './CardActions';
import { CardRow } from './CardRow';
import { DeckCount } from './DeckCount';
import { useSettled } from './useSettled';
import { balanceTone } from './PlayerStrip';

interface Props {
  roomId: string;
  snapshot: ViewSnapshot;
  table: TableView; // the snapshot's
  me: ViewPlayer;
  phase: WatchPhase;
  chime: boolean;
}

export const CardPlay: React.FC<Props> = ({ roomId, snapshot, table, me, phase, chime }) => {
  const link = useCardLink(roomId, me.id, table.step);
  const settled = useSettled(table.step);
  const [skin] = React.useState(() => skinOf(loadSettings().cardSkin));
  const nameOf = (id: string | null) => snapshot.players.find(p => p.id === id)?.name ?? '';

  const open = table.phase === 'bet' || table.phase === 'challenger' || table.phase === 'dealer';
  const decider = whoDecides(table);
  const myTurn = decider === me.id;
  const over = phase === 'ended' || phase === 'newer';
  // The dealer's phase rings too: their phone may have been lying on the table all along
  useTurnChime(myTurn && !over ? `${table.handId}:${table.phase === 'dealer'}` : null, chime);

  const myCard = link.card && link.card.playerId === me.id && link.card.handId === table.handId ? link.card.card : null;
  const watching = me.id !== table.dealerId && me.id !== table.challengerId;
  const side = (who: 'dealer' | 'challenger') => {
    const id = who === 'dealer' ? table.dealerId : table.challengerId;
    const mine = id === me.id;
    const covered = table[who].length > 0 && table[who][0] === null;
    const secret = mine && covered && myCard !== null;
    const cards = secret ? [myCard, ...table[who].slice(1)] : table[who];
    const total = secret ? points(cards as Card[]) : table[`${who}Points`];
    const role = who === 'dealer' ? 'banco' : table.betCents !== null ? `ha puntato ${formatEuro(table.betCents / 100)}` : '';
    return (
      <section
        role="group"
        aria-label={mine ? 'Le tue carte' : `Carte di ${nameOf(id) || (who === 'dealer' ? 'chi ha il banco' : 'chi gioca')}`}
        className={`card-panel min-w-0 rounded-2xl bg-[rgba(9,33,20,.5)] ${decider !== null && decider === id ? 'shadow-[inset_0_0_0_2px_var(--color-gold)]' : ''}`}
      >
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 truncate font-display text-lg leading-tight text-white">
            {mine ? 'Le tue carte' : nameOf(id) || '—'}
            {snapshot.players.find(p => p.id === id)?.bot && <BotMark className="ml-1 text-felt-text" />}
            {role && !(mine && who === 'challenger') && <span className="ml-2 font-sans text-sm font-medium text-felt-text">{role}</span>}
          </h2>
          <span className={`shrink-0 font-bold ${mine ? 'text-lg leading-tight' : 'text-sm'} ${total !== null && total > 15 ? 'text-loss' : 'text-gold-text'}`}>
            {total !== null ? sum(total) : ''}
          </span>
        </div>
        <CardRow
          cards={cards}
          handId={table.handId}
          skin={skin}
          width={mine ? 66 : watching ? 52 : 40}
          gap={8}
          // Never turned over: its owner has seen it from the start
          cover={mine && cards[0] && <PlayingCard card={cards[0]} skin={skin} />}
        />
        {mine && (
          <p className="mt-1 min-h-[18px] text-[13px] leading-[18px] text-felt-text">
            {secret ? (cards.length > 1 ? 'La prima la vedi solo tu' : 'La vedi solo tu') : covered ? 'La tua carta sta arrivando' : ''}
          </p>
        )}
      </section>
    );
  };
  // One's own cards are nearer, at the bottom; who watches has the challenger's there
  const below = table.dealerId === me.id ? 'dealer' : 'challenger';
  const above = below === 'dealer' ? 'challenger' : 'dealer';

  const said = table.phase === 'done'
    ? outcomeText(table, nameOf, me.id)
    : open
      ? myTurn
        ? ''
        : table.missing.includes(decider ?? '')
          ? `Il telefono di ${nameOf(decider)} non è collegato`
          : `${nameOf(decider)} sta decidendo`
      : table.voided ? 'Mano annullata' : '';

  // The next hand: also while the last one is still on show
  const next = !open ? snapshot.challengerId : null;
  const dealing = !!next && snapshot.dealerId === me.id;
  const missing = next ? [snapshot.dealerId, next].filter((id): id is string => !!id && table.missing.includes(id)) : [];
  const passed = !open && !next;
  const limit = snapshot.giriPerDealer;
  const off = !settled || link.pending || link.host === false || phase !== 'live';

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
      <header className="flex items-end justify-between gap-3 rounded-2xl bg-[rgba(9,33,20,.5)] px-3 py-1.5">
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight text-white">{me.name}</p>
          <p
            data-testid="my-balance"
            aria-label={`Il tuo saldo: ${formatBalance(me.balance)}`}
            className={`font-display text-[32px] leading-none tabular-nums ${balanceTone(me.balance)}`}
          >
            {formatBalance(me.balance)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm leading-tight text-felt-text">
            Piatto <span data-testid="pot-amount" className="ml-1 font-display text-2xl leading-none text-gold-text tabular-nums">{formatEuro(snapshot.pot)}</span>
          </p>
          <p className="mt-1 min-h-[18px] text-[13px] leading-[18px] text-felt-text">
            {open && table.challengerId === me.id && table.betCents !== null
              ? `Hai puntato ${formatEuro(table.betCents / 100)}`
              : <DeckCount left={table.left}>{table.left === 1 ? '1 carta' : `${table.left} carte`} nel mazzo</DeckCount>}
          </p>
        </div>
      </header>

      <div className="flex min-w-0 flex-col gap-2.5">
        {side(above)}
        {side(below)}
      </div>

      <div className="flex min-w-0 flex-col gap-2.5">
        <div className={said ? 'text-center' : 'sr-only'}>
          <p role="status" data-testid="card-status" className="font-display text-2xl leading-tight text-white">{said}</p>
        </div>
        {news && <p role="alert" className="rounded-xl bg-black/30 px-3 py-2 text-center text-sm font-semibold text-loss">{news}</p>}
        {!over && myTurn && (
          <CardActions
            key={table.handId}
            phase={table.phase === 'bet' ? 'bet' : 'cards'}
            ante={snapshot.ante}
            pot={snapshot.pot}
            allInDisabled={!snapshot.allInAllowed}
            sound
            disabled={off}
            onBet={cents => link.play('bet', cents)}
            onCard={() => link.play('card')}
            onStand={() => link.play('stand')}
          />
        )}
        {!over && next && (
          <div className="flex flex-col gap-2 text-center text-[15px] text-felt-text">
            {snapshot.players.find(p => p.id === snapshot.dealerId)?.bot && missing.length === 0 && <p>Il banco dà le carte da solo</p>}
            {!dealing && <p>{next === me.id ? 'Adesso tocca a te' : `Adesso tocca ${to(nameOf(next))}`}</p>}
            {missing.length > 0 && <p className="font-semibold text-white">{waitingFor(missing.map(nameOf))}</p>}
            {dealing && (
              <>
                {limit !== null && snapshot.giro > limit && <p>{limit}° giro finito: il banco si chiude dal telefono al centro.</p>}
                <button
                  type="button"
                  disabled={off || missing.length > 0}
                  onClick={() => { haptic(14, true); link.play('deal'); }}
                  className="min-h-[56px] w-full rounded-2xl bg-porcelain px-3 text-lg font-bold leading-tight text-ink disabled:opacity-40"
                >
                  Dai le carte {to(nameOf(next))}
                </button>
              </>
            )}
          </div>
        )}
        {!over && passed && (
          <p className="text-center text-[15px] text-felt-text">
            {table.phase === 'done' && snapshot.dealerId !== table.dealerId
              ? `Il banco passa ${to(nameOf(snapshot.dealerId))}: si raccolgono le puntate dal telefono al centro.`
              : 'Si raccolgono le puntate dal telefono al centro.'}
          </p>
        )}
      </div>
    </div>
  );
};

export default CardPlay;
