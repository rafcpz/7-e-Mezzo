import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Button } from './Button';
import { CardsBoundary } from './CardsBoundary';
import { SharePanelBoundary } from './SharePanelBoundary';
import { DeckCount } from './DeckCount';
import { PlayerStrip } from './PlayerStrip';
import { ProposalPanel } from './ProposalPanel';
import { formatBalance, formatEuro } from '../balances';
import { loadSettings, saveCardSkin } from '../settings';
import { giroText } from '../sync/giroText';
import { loadIdentity, loadPlateShown, loadTurnSound, saveIdentity, savePlateShown, saveTurnSound } from '../sync/room';
import { unlockChime } from '../sync/turnChime';
import { useChimeUnlock, useTurnChime } from '../sync/useTurnChime';
import { staleSeconds } from '../sync/watchState';
import { useWatch } from '../sync/useWatch';
import { useViewerLink } from '../sync/useViewerLink';
import { isMyTurn } from '../sync/proposalMessage';
import { eveningOf } from '../sync/viewStats';
import { waitingText } from '../sync/waitingText';
import { Evening } from './Evening';
import { useEnding } from './useEnding';
import { installer } from '../install/install';
import { useWakeLock } from '../tavolo/useWakeLock';
import type { ViewSnapshot } from '../sync/snapshot';

// The page of someone watching a shared game: it can only propose its own bet. One player is on one
// phone at a time. It must not import the game store, nor the coin plate but through the lazy WatchTable: it
// draws the snapshot it receives.

// The app's own cards, with their drawings: only for a game that uses them
const CardPlay = lazy(() => import('./CardPlay'));
const DeckPicker = lazy(() => import('./DeckPicker'));

// The plate with its coins: only while it is shown
const WatchTable = lazy(() => import('./WatchTable'));

/** Without the plate (its download failed) the page goes on as if it were hidden. */
class PlateBoundary extends React.Component<{ onFail: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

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
    if (watch.phase === 'older') return <Message>Il telefono al centro ha una versione vecchia dell'app: va ricaricata lì la pagina.</Message>;
    return <Message>Mi collego…</Message>;
  }

  if (!me || choosing) {
    const lost = snapshot.players.find(p => p.id === turnedAwayFrom && link.taken.includes(p.id));
    return (
      <main className="min-h-screen px-4 py-8 font-sans text-felt-text max-w-md mx-auto">
        <h1 className="font-display text-3xl text-white mb-1">Chi sei?</h1>
        <p className="mb-4 text-sm text-felt-text">La matta vede quanti telefoni sono collegati.</p>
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
                  className="w-full min-h-[48px] rounded-xl bg-black/25 px-4 py-2 text-left font-display text-lg text-white inset-shadow-hairline cursor-pointer disabled:cursor-default disabled:bg-black/10 disabled:text-felt-muted"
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
      <Button onClick={() => location.reload()}>Aggiorna</Button>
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
  const cards = snapshot.table;
  const [skin, setSkin] = useState(() => loadSettings().cardSkin);
  const [pickingDeck, setPickingDeck] = useState(false);
  const [plateOn, setPlateOn] = useState(() => loadPlateShown());
  const [plateFailed, setPlateFailed] = useState(false);
  const togglePlate = () => {
    savePlateShown(!plateOn);
    setPlateOn(!plateOn);
    setPlateFailed(false);
  };

  const live = watch.phase === 'live';
  const over = watch.phase === 'ended' || watch.phase === 'newer';
  const myTurn = !cards && !over && isMyTurn(snapshot, me.id);
  // The bank has just passed to you. With the app's cards it is the deal that rings (CardPlay)
  const myBank = !cards && !over && !snapshot.ended && !snapshot.roundActive && snapshot.recent.length > 0 && snapshot.dealerId === me.id;
  useTurnChime(myBank ? 'bank' : null, sound);
  // The game is over, or the evening was closed: its numbers are all there is left to show
  const endShown = useEnding(snapshot.ended ? 'ended' : null) || watch.phase === 'ended';
  const evening = endShown ? eveningOf(snapshot) : null;
  // On your turn with a real deck the keys take the plate's place: all of it fits one screen
  const plate = plateOn && !plateFailed && !over && !myTurn;
  const dealer = snapshot.players.find(p => p.id === snapshot.dealerId);
  const left = snapshot.players.filter(p => p.away);
  const balances = Object.fromEntries(snapshot.players.map(p => [p.id, p.balance]));
  const giro = giroText(snapshot.giro, snapshot.giriPerDealer);
  const potInHeader = !plate || !!cards; // under the cards the plate may be below the fold

  const status =
    watch.phase === 'offline'
      ? `Non aggiornato da ${staleSeconds(watch, watch.now) ?? 0} s`
      : watch.phase === 'ended'
        ? 'La partita non esiste o è finita.'
        : watch.phase === 'newer'
          ? 'Questa pagina è vecchia: aggiornala per vedere la partita.'
          : 'In diretta';

  const figure = 'font-display text-[34px] leading-[1.1] font-bold tabular-nums';
  const header = (
    <header className="flex flex-col gap-2 rounded-2xl bg-felt-deep px-4 py-3 shadow-lg">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Il tuo saldo</h1>
          <p data-testid="my-balance" aria-label={`Il tuo saldo: ${formatBalance(me.balance)}`} className={`${figure} text-white`}>{formatBalance(me.balance)}</p>
        </div>
        {potInHeader ? (
          <div className="text-right">
            <p className="text-base font-semibold">Piatto</p>
            <p data-testid="pot-amount" className={`${figure} text-gold-text`}>{formatEuro(snapshot.pot)}</p>
          </div>
        ) : (
          <div className="min-w-0 text-right">
            <p className="text-base font-semibold">{giro}</p>
            {dealer && <p className="truncate text-body text-felt-soft">matta {dealer.name}</p>}
          </div>
        )}
      </div>
      {potInHeader && (
        <p className="flex flex-wrap items-center gap-x-1.5 text-body leading-snug text-felt-soft">
          <span>{dealer && <>Matta {dealer.name} · </>}{giro.toLowerCase()}</span>
          {cards && <>· <DeckCount left={cards.left}>{cards.left === 1 ? '1 carta' : `${cards.left} carte`}</DeckCount></>}
        </p>
      )}
    </header>
  );
  // Good news is only a dot at the bottom; the rest is said where it is read
  const statusNews = !live && (
    <p data-testid="watch-status" role="status" className="rounded-2xl bg-black/30 px-4 py-2.5 text-center text-body font-semibold text-white">
      {status}
      {watch.phase === 'ended' && <> <WayOut /></>}
      {watch.phase === 'newer' && <> <Button variant="quiet" onClick={() => location.reload()}>Aggiorna</Button></>}
    </p>
  );

  const table = plate ? (
    <PlateBoundary onFail={() => setPlateFailed(true)}>
      <Suspense fallback={<div className="watch-table" />}>
        <WatchTable snapshot={snapshot} meId={me.id} />
      </Suspense>
    </PlateBoundary>
  ) : !evening && (
    <section>
      <h2 className="mb-2 text-body font-semibold">Al tavolo</h2>
      <PlayerStrip
        players={snapshot.players.filter(p => !p.away && p.id !== me.id).map(p => ({ ...p, roundsPlayed: 0 }))}
        dealerId={snapshot.dealerId}
        challengerId={snapshot.roundActive ? snapshot.challengerId : null}
        balances={balances}
        played={snapshot.players.filter(p => p.played).map(p => p.id)}
      />
    </section>
  );
  const summary = evening && (
    <section aria-labelledby="fine" className="flex flex-col gap-3 rounded-2xl bg-felt-deep p-4 shadow-lg">
      <h2 id="fine" className="text-center font-display text-[28px] leading-[1.15] font-bold text-white">
        {snapshot.ended ? 'Partita finita' : 'Riepilogo della serata'}
      </h2>
      <Evening
        players={snapshot.players.map(p => ({ ...p, roundsPlayed: 0 }))}
        balances={balances}
        pot={snapshot.pot}
        stats={evening}
        rules={{ giriPerDealer: snapshot.giriPerDealer, recoverGiri: snapshot.stats?.recoverGiri }}
        over
      />
    </section>
  );
  const rest = (
    <>
      {table}
      {left.length > 0 && !evening && (
        <p className="text-sm">Usciti: {left.map(p => `${p.name} ${formatBalance(p.balance)}`).join(', ')}</p>
      )}
      {/* It takes the room that is left, and scrolls in there */}
      <section className="flex min-h-[132px] flex-1 flex-col">
        <div className="flex min-h-[28px] items-center justify-between">
          <h2 className="text-body font-semibold">Ultime mani</h2>
          {!myTurn && !over && (
            <Button variant="quiet" className="-my-2 pr-0!" onClick={togglePlate}>{plateOn && !plateFailed ? 'Nascondi piatto' : 'Mostra piatto'}</Button>
          )}
        </div>
        <div className="relative flex-1">
          <ul className="absolute inset-0 overflow-y-auto text-base">
            {snapshot.recent.map(l => (
              <li key={l.id} className="flex justify-between gap-3 border-b border-white/10 py-1.5">
                <span className="min-w-0">{l.message}</span>
                {l.amount !== undefined && <span className="shrink-0 tabular-nums">{formatBalance(l.amount)}</span>}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="flex min-h-[44px] items-center justify-between gap-1 text-body">
        {live && (
          <p data-testid="watch-status" className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-win" />{status}
          </p>
        )}
        <Button variant="quiet" className="min-w-0 px-2!" onClick={onChange}>
          <span className="truncate py-1">Non sei {me.name}?</span>
        </Button>
        {cards && <Button variant="quiet" className="px-2!" aria-haspopup="dialog" onClick={() => setPickingDeck(true)}>Mazzo</Button>}
        <button
          type="button"
          aria-label={sound ? 'Spegni il suono' : 'Accendi il suono'}
          aria-pressed={sound}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
          onClick={onSound}
        >
          {sound ? <Volume2 size={22} strokeWidth={1.8} /> : <VolumeX size={22} strokeWidth={1.8} />}
        </button>
      </footer>
    </>
  );

  // One box holds all that is above the table: the coins follow the table when it grows (WatchTable)
  const page = 'mx-auto flex min-h-[100dvh] max-w-md flex-col gap-3.5 px-4 pt-3 pb-1 font-sans text-felt-text';
  if (cards) {
    return (
      <main className={`card-page ${page}`}>
        <div className="flex flex-col gap-3.5">
          {header}
          {statusNews}
          {summary}
          {!summary && <CardsBoundary>
            <Suspense fallback={<div className="min-h-[360px]" />}>
              <CardPlay key={me.id} roomId={roomId} snapshot={snapshot} table={cards} me={me} phase={watch.phase} chime={sound} skin={skin} />
            </Suspense>
          </CardsBoundary>}
        </div>
        {rest}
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

  const waiting = myTurn || over || summary ? null : waitingText(snapshot, me.id);
  return (
    <main className={page}>
      <div className="flex flex-col gap-3.5">
        {header}
        {statusNews}
        {summary}
        {waiting && (
          <div role="status" className="rounded-2xl bg-black/30 px-4 py-3 text-center">
            <p className="font-display text-[28px] leading-[1.15] font-bold text-white break-words">{waiting.title}</p>
            {waiting.note && <p className="mt-1 text-base">{waiting.note}</p>}
          </div>
        )}
        <ProposalPanel
          key={me.id}
          snapshot={snapshot}
          me={me}
          phase={watch.phase}
          own={link.own}
          send={link.send}
          chime={sound}
        />
      </div>
      {rest}
    </main>
  );
};

export const WatchView: React.FC<{ roomId: string | null }> = ({ roomId }) =>
  roomId === null ? <Message action={<WayOut />}>Questo link non è valido.</Message> : <WatchRoom roomId={roomId} />;

export default WatchView;
