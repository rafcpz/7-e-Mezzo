// What a player's phone says while others play, with a real deck. Pure.
import { formatEuro } from '../balances';
import { to } from '../carte/words';
import { giroAfterHand } from '../gameState';
import type { ViewSnapshot } from './snapshot';

export function waitingText(s: ViewSnapshot, meId: string): { title: string; note: string } {
  const nameOf = (id: string | null) => s.players.find((p) => p.id === id)?.name ?? '';
  if (s.ended) return { title: 'Partita finita', note: '' };
  if (!s.roundActive || s.challengerId === null) {
    return {
      title: s.dealerId === meId ? 'Tieni tu il banco' : `${nameOf(s.dealerId)} tiene il banco`,
      note: s.roundActive ? '' : 'si raccolgono le imposte',
    };
  }
  const bet = s.betCents ? `sta puntando ${formatEuro(s.betCents / 100)}` : 'sta puntando…';
  // Who really comes next, if this hand does not empty the pot. After the dealer's last giro the bank passes
  const played = s.players.filter((p) => p.played).map((p) => p.id);
  const { nextId, giroComplete } = giroAfterHand(s.players.filter((p) => !p.away), s.dealerId, played, s.challengerId);
  const last = giroComplete && s.giriPerDealer !== null && s.giro >= s.giriPerDealer;
  const then = last || nextId === '' || nextId === s.challengerId ? '' : ` · poi tocca ${nextId === meId ? 'a te' : to(nameOf(nextId))}`;
  return { title: `Sta giocando ${nameOf(s.challengerId)}`, note: bet + then };
}
