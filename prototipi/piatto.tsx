// Test page for the plate: not part of the app. Open it with `npm run dev`
// at http://localhost:5173/7-e-Mezzo/prototipi/piatto.html
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import CoinPlate, { systemReducesMotion, type CoinPlateHandle } from '../tavolo/CoinPlate';

const PLAYERS = ['Marco', 'Luca', 'Giulia', 'Andrea'];
const BETS = [10, 20, 50, 100, 200];
const eur = (cents: number) => (cents / 100).toFixed(2).replace('.', ',') + ' €';

function Prova() {
  const plate = useRef<CoinPlateHandle>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [pot, setPot] = useState(0);
  const [who, setWho] = useState(1);
  const [sound, setSound] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fullMotion, setFullMotion] = useState(false);
  const reduced = systemReducesMotion() && !fullMotion;

  const run = async (change: number, move: () => Promise<void>) => {
    setBusy(true); setPot(p => p + change);
    await move();
    setBusy(false);
  };
  const ante = () => run(20 * PLAYERS.length, () =>
    Promise.all(PLAYERS.map((_, i) => new Promise(r => setTimeout(r, i * 110)).then(() => plate.current!.throwIn(20, cards.current[i])))).then(() => {}));
  const dealerWins = (c: number) => run(c, () => plate.current!.throwIn(c, cards.current[who]));
  const playerWins = (c: number) => run(-c, () => plate.current!.takeOut(c, cards.current[who]));
  const closeBank = () => run(-pot, () => plate.current!.clear(cards.current[0]));

  const btn = 'rounded-xl px-3 py-2.5 font-semibold text-sm shadow disabled:opacity-40';
  return (
    <main className="min-h-screen flex flex-col items-center gap-5 p-4 text-white select-none"
      style={{ background: 'radial-gradient(70% 45% at 50% 26%, rgba(255,236,190,.13), transparent 70%), radial-gradient(130% 90% at 50% 30%, transparent 35%, rgba(0,0,0,.55) 100%), linear-gradient(#1E5B3A, #113522)', fontFamily: 'Figtree, system-ui, sans-serif' }}>
      <div className="w-full max-w-md flex justify-between items-center text-sm text-emerald-100">
        <span>Banco: <b className="text-white text-lg" style={{ fontFamily: "'Bodoni Moda', serif" }}>Marco</b></span>
        <button className="underline" onClick={() => setSound(s => !s)}>{sound ? 'Suono attivo' : 'Suono spento'}</button>
      </div>

      {reduced && (
        <div className="w-full max-w-md rounded-xl bg-black/30 p-3 text-sm text-emerald-50">
          Il sistema chiede animazioni ridotte, quindi le monete compaiono già nel piatto senza volare.
          Su Windows: Impostazioni, Accessibilità, Effetti visivi, Effetti animazione.
          <button className="block mt-2 underline font-semibold" onClick={() => setFullMotion(true)}>Mostra le animazioni comunque</button>
        </div>
      )}

      <CoinPlate ref={plate} sound={sound} motion={fullMotion ? 'full' : 'auto'}>
        <div className="absolute left-1/2 bottom-[11%] -translate-x-1/2 text-4xl font-bold text-[#1A2620] whitespace-nowrap"
          style={{ fontFamily: "'Bodoni Moda', serif", textShadow: '0 0 2px #fff, 0 0 10px #fff, 0 0 18px #fff' }}>
          {eur(pot)}
        </div>
      </CoinPlate>

      <div className="flex gap-2 w-full max-w-md">
        {PLAYERS.map((name, i) => (
          <div key={name} ref={el => { cards.current[i] = el; }} onClick={() => i && setWho(i)}
            className={`flex-1 rounded-xl px-2 py-2 text-center cursor-pointer ${i === 0 ? 'ring-1 ring-[#C9A445]' : ''} ${i === who ? 'bg-[#C9A445]/40' : 'bg-black/25'}`}
            style={{ fontFamily: "'Bodoni Moda', serif" }}>{name}</div>
        ))}
      </div>

      <div className="w-full max-w-md flex flex-col gap-3">
        <button className={`${btn} bg-white text-neutral-900`} disabled={busy} onClick={ante}>Raccogli le puntate (tutti 0,20 €)</button>
        <div className="text-sm text-emerald-100">Vince il banco: {PLAYERS[who]} paga nel piatto</div>
        <div className="flex flex-wrap gap-2">{BETS.map(c => <button key={c} className={`${btn} bg-white text-neutral-900`} disabled={busy} onClick={() => dealerWins(c)}>{eur(c)}</button>)}</div>
        <div className="text-sm text-emerald-100">Vince {PLAYERS[who]}: prende dal piatto</div>
        <div className="flex flex-wrap gap-2">{BETS.map(c => <button key={c} className={`${btn} bg-[#0E2E1D] ring-1 ring-white/25`} disabled={busy || c > pot} onClick={() => playerWins(c)}>{eur(c)}</button>)}</div>
        <button className={`${btn} bg-transparent underline`} disabled={busy || !pot} onClick={closeBank}>Chiudi banco (Marco prende tutto)</button>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Prova /></StrictMode>);
