/** The dealer's giro as the other phones read it. The limit blocks nothing, so the giro can pass it. */
export const giroText = (giro: number, limit: number | null | undefined): string => {
  if (!limit) return `Giro ${giro}`;
  if (giro <= limit) return `Giro ${giro} di ${limit}`;
  return `Giro ${giro} (${limit === 1 ? 'previsto' : 'previsti'} ${limit})`;
};
