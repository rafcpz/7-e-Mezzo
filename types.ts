import type { CardsState } from './carte/hand';
import type { BotStyle } from './carte/bots';

export interface Player {
  id: string;
  name: string;
  isDealer: boolean;
  roundsPlayed: number;
  away?: boolean; // left the table; still counted in balances and statistics
  bot?: boolean; // moved by the app (with the app's own cards only); everybody may know
}

export interface Movement {
  playerId: string;
  amount: number; // signed: + the player gains, - the player pays
}

export interface GameLog {
  id: string;
  timestamp: number;
  message: string;
  amount?: number;
  type: 'ante' | 'win' | 'loss' | 'collect' | 'info' | 'seat' | 'skip';
  movements?: Movement[]; // per-player money movements caused by this entry
  free?: true; // «Banco senza pagare»: not a hand of the giro
  dealerId?: string; // the dealer after this entry, when it changes the dealer
}

export interface GameRules {
  allowAllInFirstGiro: boolean; // "Tutto" allowed in the dealer's first giro
  giriPerDealer: number | null; // giri per dealer, null = no limit and no end of the game
  recoverGiri?: boolean; // a dealer whose bank went short makes up for the giri later; absent = no
  burnFours?: boolean; // with the app's cards: a 4 held alone may be changed for another card; absent = no
  freeBank?: boolean; // with a real deck: «Banco senza pagare» (gameStore.freeBank); absent = no
}

export interface GameState {
  players: Player[];
  pot: number;
  ante: number;
  rules: GameRules;
  firstDealerId: string | null;
  currentDealerId: string | null;
  roundActive: boolean;
  logs: GameLog[];
  gameRound: number;
  playersPlayedThisRound: string[]; // Tracks who played against current dealer in this specific round
}

export enum GameView {
  SETUP = 'SETUP',
  PLAY = 'PLAY'
}
// One undo step: the state before a move, without the logs (logs are only ever
// prepended, so the first `logCount` of them can be recovered from the current state).
export interface HistoryEntry {
  state: Omit<GameState, 'logs'>;
  logCount: number;
}

// What is saved on the device: the current game plus its undo history.
export interface SavedGame {
  version: 1;
  state: GameState;
  history: HistoryEntry[];
  cards?: CardsState; // the app's own deck and hand; absent when playing with a real deck
  bots?: Record<string, BotStyle>; // the secret characters of the app's players; never copied anywhere else
}
