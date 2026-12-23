// The little robot beside the name of a player the app moves. The same for all of them: their character is
// a secret, so nothing here may depend on it.
import React from 'react';
import { Bot } from 'lucide-react';

export const BotMark: React.FC<{ size?: number; className?: string }> = ({ size = 15, className = '' }) => (
  <Bot size={size} role="img" aria-label="giocatore dell'app" className={`inline-block shrink-0 align-[-0.12em] ${className}`} />
);
