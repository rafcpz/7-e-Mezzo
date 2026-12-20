export interface Player {
  id: string;
  name: string;
  isDealer: boolean;
  roundsPlayed: number;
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
  type: 'ante' | 'win' | 'loss' | 'collect' | 'info';
  movements?: Movement[]; // per-player money movements caused by this entry
}

export interface GameState {
  players: Player[];
  pot: number;
  ante: number;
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