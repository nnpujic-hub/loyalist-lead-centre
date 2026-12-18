/** Integer cents so monthly splits of verified CAD amounts stay exact. */
export function toCents(amount: number): number {
  const negative = amount < 0;
  const [whole, fraction = ""] = Math.abs(amount).toFixed(2).split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  return negative ? -cents : cents;
}

export function centsToCad(cents: number): number {
  return cents / 100;
}

/**
 * Spread `totalCents` across `days`. Earlier days get the base amount.
 * The last days pick up one extra cent so the days sum to `totalCents`.
 */
export function spreadCents(totalCents: number, days: readonly string[]): Map<string, number> {
  const map = new Map<string, number>();
  if (days.length === 0 || totalCents === 0) return map;
  const base = Math.trunc(totalCents / days.length);
  const remainder = totalCents - base * days.length;
  const extraStart = days.length - remainder;
  days.forEach((day, index) => {
    const amount = base + (index >= extraStart ? 1 : 0);
    if (amount !== 0) map.set(day, (map.get(day) ?? 0) + amount);
  });
  return map;
}

export function addCents(target: Map<string, number>, extra: ReadonlyMap<string, number>): void {
  for (const [day, cents] of extra) {
    target.set(day, (target.get(day) ?? 0) + cents);
  }
}

export function sumCents(days: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const cents of days.values()) total += cents;
  return total;
}
