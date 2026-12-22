/** Whether a name is already at the table, ignoring case and outer spaces; `except` is the player being renamed. */
export const isNameTaken = (names: string[], name: string, except?: number): boolean => {
  const wanted = name.trim().toLowerCase();
  return names.some((n, i) => i !== except && n.trim().toLowerCase() === wanted);
};
