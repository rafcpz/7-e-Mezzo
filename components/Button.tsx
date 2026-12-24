// The buttons with words on them, one look for each job. Gold is not one of them: on this table it means
// "chosen" or "your turn" (seats, chips, pills). The keys of the bet and the chips have their own shape.
import React from 'react';

const VARIANT = {
  primary: 'bg-porcelain text-ink font-bold',            // the move to make
  secondary: 'text-white font-semibold inset-shadow-outline',
  quiet: 'text-felt-text font-medium underline underline-offset-4', // a way out, as small as a link
  danger: 'bg-loss text-ink font-bold',                  // what cannot be taken back
};
const SIZE = {
  lg: 'min-h-[56px] rounded-2xl px-4 text-lg',           // the one move of a screen
  md: 'min-h-[48px] rounded-2xl px-4 text-lead',
  sm: 'min-h-[44px] rounded-xl px-3 text-body',          // in a panel, or beside something
  pill: 'min-h-[44px] rounded-full px-4 text-body',      // on a row, beside what it acts on
};

interface Props extends React.ComponentProps<'button'> {
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
}

/** `className` is for its place in the page (width, margins, inner gaps), not for its look. */
export const Button: React.FC<Props> = ({ variant = 'primary', size = 'md', className = '', type = 'button', ...rest }) => (
  <button
    type={type}
    className={`inline-flex min-w-[44px] items-center justify-center leading-tight disabled:opacity-40 disabled:cursor-default ${VARIANT[variant]} ${variant === 'quiet' ? 'min-h-[44px] px-3 text-sm' : SIZE[size]} ${className}`}
    {...rest}
  />
);
