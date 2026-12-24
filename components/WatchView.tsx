import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { CardsBoundary } from './CardsBoundary';
import { SharePanelBoundary } from './SharePanelBoundary';
import { PlayerStrip, balanceTone } from './PlayerStrip';
import { ProposalPanel } from './ProposalPanel';
import { formatBalance, formatEuro } from '../balances';
import { loadSettings, saveCardSkin } from '../settings';
import { giroText } from '../sync/giroText';
import { loadIdentity, loadTurnSound, saveIdentity, saveTurnSound } from '../sync/room';
import { unlockChime } from '../sync/turnChime';
import { useChimeUnlock } from '../sync/useTurnChime';
import { staleSeconds } from '../sync/watchState';
import { useWatch } from '../sync/useWatch';
import { useViewerLink } from '../sync/useViewerLink';
import { isMyTurn } from '../sync/proposalMessage';
import { installer } from '../install/install';
import { useWakeLock } from '../tavolo/useWakeLock';
import type { Player } from '../types';
import type { ViewSnapshot } from '../sync/snapshot';

// The page of someone watching a shared game: it can only propose its own bet. One player is on one
// phone at a time. It must not import the game store, the coin sounds or the coin plate: it draws the
// snapshot it receives.

// The app's own cards, with their drawings: only for a game that uses them
const CardPlay = lazy(() => import('./CardPlay'));
const DeckPicker = lazy(() => import('./DeckPicker'));

const noop = () => {};
const timeFormat = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });

const Message: React.FC<{ children: React.ReactNode; action?: React.ReactNode }> = ({ children, action }) => (
  <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center font-sans text-felt-text">
    <p role="status" className="text-lg max-w-sm">{children}</p>
    {action}
  </main>
);

// A link may open in the installed app, which has no address bar: a page with nothing left needs a way out
const WayOut: React.FC = () =>
  installer?.installed() ? (
    <a href="#" className="min-h-[44px] px-3 inline-flex items-center underline">Vai alla schermata iniziale</a>
  ) : null;

const WatchRoom: React.FC<{ roomId: string }> = ({ roomId }) => {
  const watch = useWatch(roomId);
  const [identity, setIdentity] = useState<string | null>(() => loadIdentity(roomId));
  const [choosing, setChoosing] = useState(false);
  // The player this phone was turned away from: said on "Chi sei?" while another phone has it
  const [turnedAwayFrom, setTurnedAwayFrom] = useState<string | null>(null);
  const [sound, setSound] = useState(() => loadTurnSound());
  useWakeLock(true);

  useChimeUnlock(sound);
  const toggleSound = () => {
    saveTurnSound(!sound);
    setSound(!sound);
    if (!sound) unlockChime(); // this tap is the gesture
  };

  const snapshot = watch.snapshot;
  const me = snapshot?.players.find(p => p.id === identity && !p.bot) ?? null;
  // The phone takes part (it is counted, and may propose) also while "Chi sei?" is up, and offline
  const link = useViewerLink(roomId, snapshot !== null && watch.phase !== 'ended', me?.id ?? null, playerId => {
    setTurnedAwayFrom(playerId);
    setIdentity(null);
    setChoosing(false);
  });
  if (!snapshot) {
    if (watch.phase === 'ended') return <Message action={<WayOut />}>La partita non esiste o è finita.</Message>;
    if (watch.phase === 'invalid') return <Message action={<WayOut />}>Questo link non è valido.</Message>;
    if (watch.phase === 'newer') return <NewerMessage />;
    return <Message>Mi collego…</Message>;
  }

  if (!me || choosing) {
    const lost = snapshot.players.find(p => p.id === turnedAwayFrom && link.taken.includes(p.id));
    return (
      <main className="min-h-screen px-4 py-8 font-sans text-felt-text max-w-md mx-auto">
        <h1 className="font-display text-3xl text-white mb-1">Chi sei?</h1>
        <p className="mb-4 text-sm text-felt-text">Chi tiene il banco vede quanti telefoni sono collegati.</p>
        {lost && (
          <p role="alert" className="mb-3 rounded-xl bg-black/30 px-3 py-2 text-sm font-semibold text-white">
            {lost.name} è già su un altro telefono.
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {snapshot.players.filter(p => !p.bot).map(p => {
            const held = link.taken.includes(p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={held}
                  className="w-full min-h-[48px] rounded-xl bg-black/25 px-4 py-2 text-left font-display text-lg text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.12)] cursor-pointer disabled:cursor-default disabled:bg-black/10 disabled:text-felt-muted"
                  onClick={() => {
                    saveIdentity(roomId, p.id);
                    setIdentity(p.id);
                    setChoosing(false);
                    setTurnedAwayFrom(null);
                  }}
                >
                  {p.name}
                  {p.away && <span className="ml-2 font-sans text-sm text-felt-muted">uscito</span>}
                  {held && <span className="block font-sans text-sm">già su un altro telefono</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    );
  }

  return (
    <Table
      roomId={roomId}
      snapshot={snapshot}
      meId={me.id}
      watch={watch}
      link={link}
      onChange={() => setChoosing(true)}
      sound={sound}
      onSound={toggleSound}
    />
  );
};

const NewerMessage: React.FC = () => (
  <Message
    action={
      <button
        type="button"
        className="min-h-[48px] rounded-xl bg-gold px-6 font-sans font-semibold text-ink cursor-pointer"
        onClick={() => location.reload()}
      >
        Aggiorna
      </button>
    }
  >
    Questa pagina è vecchia: aggiornala per vedere la partita.
  </Message>
);

const Table: React.FC<{
  roomId: string;
  snapshot: ViewSnapshot;
  meId: string;
  watch: ReturnType<typeof useWatch>;
  link: ReturnType<typeof useViewerLink>;
  onChange: () => void;
  sound: boolean;
  onSound: () => void;
}> = ({ roomId, snapshot, meId, watch, link, onChange, sound, onSound }) => {
  const me = snapshot.players.find(p => p.id === meId)!;
  const [skin, setSkin] = useState(() => loadSettings().cardSkin);
  const [pickingDeck, setPickingDeck] = useState(false);
  const stale = staleSeconds(watch, watch.now);
  const seated: Player[] = snapshot.players
    .filter(p => !p.away)
    .map(p => ({ id: p.id, name: p.name, isDealer: p.isDealer, roundsPlayed: 0, bot: p.bot }));
  const left = snapshot.players.filter(p => p.away);
  const dealer = snapshot.players.find(p => p.id === snapshot.dealerId);
  const challenger = snapshot.players.find(p => p.id === snapshot.challengerId);
  const balances = Object.fromEntries(snapshot.players.map(p => [p.id, p.balance]));
  const played = snapshot.players.filter(p => p.played).map(p => p.id);

  const status =
    watch.phase === 'offline'
      ? `Non aggiornato da ${stale ?? 0} s`
      : watch.phase === 'ended'
        ? 'La partita non esiste o è finita.'
        : watch.phase === 'newer'
          ? 'Questa pagina è vecchia: aggiornala per vedere la partita.'
          : 'In diretta';

  // The same on both pages, with a real deck and with the app's cards
  const identityRow = (
    <div className="mt-1 flex items-center justify-center">
      <button type="button" className="min-h-[44px] px-4 text-sm text-felt-text underline cursor-pointer" onClick={onChange}>
        Non sei tu?
      </button>
      {snapshot.table && (
        <button type="button" aria-haspopup="dialog" className="min-h-[44px] px-4 text-sm text-felt-text underline cursor-pointer" onClick={() => setPickingDeck(true)}>
          Mazzo
        </button>
      )}
      <button
        type="button"
        aria-label={sound ? 'Spegni il suono' : 'Accendi il suono'}
        aria-pressed={sound}
        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-felt-text cursor-pointer"
        onClick={onSound}
      >
        {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
      </button>
    </div>
  );
  const statusLine = (
    <p data-testid="watch-status" className="text-center text-sm text-felt-text">
      {status} · {timeFormat.format(new Date(snapshot.at))}
      {watch.phase === 'ended' && <> <WayOut /></>}
      {watch.phase === 'newer' && (
        <>
          {' '}
          <button type="button" className="min-h-[44px] px-3 underline cursor-pointer" onClick={() => location.reload()}>
            Aggiorna
          </button>
        </>
      )}
    </p>
  );
  const rest = (
    <>
      <section>
        <PlayerStrip players={seated} dealerId={snapshot.dealerId} meId={me.id} balances={balances} played={played} cardRef={noop} />
        {left.length > 0 && (
          <p className="mt-2 text-sm text-felt-text">
            Usciti: {left.map(p => `${p.name} ${formatBalance(p.balance)}`).join(', ')}
          </p>
        )}
      </section>

      <section>
        <h2 className="font-display text-lg text-white mb-1">Ultime mani</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {snapshot.recent.map(l => (
            <li key={l.id} className="flex justify-between gap-3">
              <span className="min-w-0">{l.message}</span>
              {l.amount !== undefined && <span className="shrink-0 tabular-nums">{formatBalance(l.amount)}</span>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );

  if (snapshot.table) {
    return (
      <main className="card-page mx-auto flex min-h-screen max-w-md flex-col gap-4 px-4 pb-6 pt-1.5 font-sans text-felt-text">
        <CardsBoundary>
          <Suspense fallback={<div className="min-h-[600px]" />}>
            <CardPlay key={me.id} roomId={roomId} snapshot={snapshot} table={snapshot.table} me={me} phase={watch.phase} chime={sound} skin={skin} />
          </Suspense>
        </CardsBoundary>
        {rest}
        <div>
          {statusLine}
          {identityRow}
        </div>
        {pickingDeck && (
          <SharePanelBoundary title="Mazzo" message="Non riesco a caricare i mazzi. Controlla la connessione e ricarica la pagina." onClose={() => setPickingDeck(false)}>
            <Suspense fallback={null}>
              <DeckPicker chosen={skin} onChoose={id => { saveCardSkin(id); setSkin(id); }} onClose={() => setPickingDeck(false)} />
            </Suspense>
          </SharePanelBoundary>
        )}
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-6 font-sans text-felt-text max-w-md mx-auto flex flex-col gap-5">
      <section className="text-center">
        <p className="font-display text-xl text-white">{me.name}</p>
        <p
          data-testid="my-balance"
          aria-label={`Il tuo saldo: ${formatBalance(me.balance)}`}
          className={`font-display text-6xl tabular-nums leading-tight ${balanceTone(me.balance)}`}
        >
          {formatBalance(me.balance)}
        </p>
        {identityRow}
      </section>

      {statusLine}

      <section className="rounded-2xl bg-black/20 px-4 py-3 text-center">
        <p className="text-sm text-felt-soft">Piatto</p>
        <p data-testid="pot-amount" className="font-display text-3xl text-gold tabular-nums">{formatEuro(snapshot.pot)}</p>
        <p className="mt-1 text-sm text-felt-text">
          {dealer && <>Banco: {dealer.name} · </>}
          {giroText(snapshot.giro, snapshot.giriPerDealer)}
        </p>
        {/* My own turn is said by the panel below */}
        {challenger && !isMyTurn(snapshot, me.id) && <p className="text-sm text-felt-text">Tocca a {challenger.name}</p>}
      </section>

      <ProposalPanel
        key={me.id}
        snapshot={snapshot}
        me={me}
        phase={watch.phase}
        own={link.own}
        send={link.send}
        chime={sound}
      />

      {rest}
    </main>
  );
};

export const WatchView: React.FC<{ roomId: string | null }> = ({ roomId }) =>
  roomId === null ? <Message action={<WayOut />}>Questo link non è valido.</Message> : <WatchRoom roomId={roomId} />;

export default WatchView;
