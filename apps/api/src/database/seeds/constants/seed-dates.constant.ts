const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function seedDate(offsetDays: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function seedTimestamp(
  offsetDays: number,
  hourUtc = 0,
  minuteUtc = 0,
): Date {
  const date = new Date(Date.now() + offsetDays * MS_PER_DAY);
  date.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return date;
}

export const SEED_DATES = {
  subscriptionStart: seedDate(-1),
  subscriptionEnd: seedDate(27),
} as const;

export const SEED_TIMESTAMPS = {
  tomatoHarvest: seedTimestamp(-8, 21, 0),
  tomatoExpiry: seedTimestamp(6, 21, 0),
  spinachHarvest: seedTimestamp(-5, 21, 0),
  spinachExpiry: seedTimestamp(3, 21, 0),
  lettuceHarvest: seedTimestamp(-4, 21, 0),
  lettuceExpiry: seedTimestamp(2, 21, 0),
  farmingSeeding: seedTimestamp(-72, 1, 30),
  farmingHarvest: seedTimestamp(-8, 23, 0),
  subscriptionPaidAt: seedTimestamp(-1, 3, 15),
} as const;
