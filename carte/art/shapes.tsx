import React from 'react';

// Small helpers shared by the card drawings. Outlines come from the group around the drawing.
export const p = (d: string, fill: string) => <path d={d} fill={fill} />;
export const c = (cx: number, cy: number, r: number, fill: string) => <circle cx={cx} cy={cy} r={r} fill={fill} />;
/** A line of its own colour; without one, the outline's. */
export const line = (d: string, width: number, stroke?: string) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
export const at = (x: number, y: number, scale: number, drawing: React.ReactNode, turn = 0) => (
  <g transform={`translate(${x} ${y})${turn ? ` rotate(${turn})` : ''} scale(${scale})`}>{drawing}</g>
);
export const mirrored = (drawing: React.ReactNode) => <g transform="matrix(-1 0 0 1 100 0)">{drawing}</g>;
/** The same drawing more than once, each time moved. */
export const each = <T,>(items: readonly T[], draw: (item: T, i: number) => React.ReactNode) =>
  items.map((item, i) => <React.Fragment key={i}>{draw(item, i)}</React.Fragment>);
export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
