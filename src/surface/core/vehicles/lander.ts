/** Task clocks advance by the actual available time, including a final partial task. */
export function spendTime(remainingMin: number, minutes: number) {
  const available = Math.max(0, remainingMin);
  const used = Number.isFinite(minutes) ? Math.min(available, Math.max(0, minutes)) : 0;
  return {remaining: available - used, finished: used === available, used};
}
