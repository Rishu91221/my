/** Utilisation is logged time over the week's capacity. A zero capacity shows a dash, never a number. */
export function utilisationPercent(loggedMinutes: number, capacityHours: number): number | null {
  if (capacityHours <= 0) return null;
  return Math.round((loggedMinutes / (capacityHours * 60)) * 100);
}
