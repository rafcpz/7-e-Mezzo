/** What the dealer reads about the phones connected to the shared game. */
export const viewersText = (count: number): string => {
  if (count === 0) return 'Nessun telefono collegato';
  return count === 1 ? '1 telefono collegato' : `${count} telefoni collegati`;
};
