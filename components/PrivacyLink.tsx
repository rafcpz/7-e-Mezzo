import React from 'react';
import { PRIVACY_HASH } from '../legal';

/** Always in a new tab: in this one it would take down the game, the link to the room or the names being typed. */
export const PrivacyLink: React.FC<{ className?: string }> = ({ className = '' }) => (
  <a
    href={PRIVACY_HASH}
    target="_blank"
    rel="noopener"
    className={`inline-flex min-h-[44px] items-center px-3 text-sm text-felt-text underline ${className}`}
  >
    Privacy e licenze
  </a>
);
