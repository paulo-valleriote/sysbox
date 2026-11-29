/** Value at quantile `q` (0..1) of an ascending-sorted list; 0 when empty. */
export function percentile(sortedAscending: ArrayLike<number>, q: number): number {
  if (sortedAscending.length === 0) return 0;
  return sortedAscending[Math.min(sortedAscending.length - 1, Math.floor(q * sortedAscending.length))]!;
}
