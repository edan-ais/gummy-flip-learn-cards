import { maxCostPerGem } from "./gems";

/** Days in a row needed to earn a mystery box. */
export const BOX_STREAK = 7;

/**
 * Mystery box prizes (BrainBucks) and their odds (weights add up to 100).
 * Kept small on purpose: a study set costs 6, so the average box (about 6) is roughly one free set a week.
 */
export const BOX_PRIZES = [
  { amount: 3, weight: 40 },
  { amount: 5, weight: 30 },
  { amount: 8, weight: 20 },
  { amount: 12, weight: 8 },
  { amount: 20, weight: 2 },
] as const;

export const boxExpected = () => BOX_PRIZES.reduce((n, p) => n + (p.amount * p.weight) / 100, 0);
/** Worst-case AI cost of an average box, in USD (a box can be earned at most once every 7 days). */
export const boxWorstCaseUsd = () => boxExpected() * maxCostPerGem();

/** Pick a prize from a number in [0, 1). */
export function pickPrize(r: number): number {
  let acc = 0;
  for (const p of BOX_PRIZES) {
    acc += p.weight / 100;
    if (r < acc) return p.amount;
  }
  return BOX_PRIZES[0].amount;
}

export type CheckinState = { days: string[]; claimed: string | null; boxes: { date: string; amount: number }[]; foods?: Record<string, string> };
export const EMPTY_CHECKIN: CheckinState = { days: [], claimed: null, boxes: [] };

const DAY = 86_400_000;
const ms = (k: string) => Date.parse(`${k}T00:00:00Z`);
const key = (t: number) => new Date(t).toISOString().slice(0, 10);
export const isDayKey = (k: unknown): k is string => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(ms(k));
export const addDays = (k: string, n: number) => key(ms(k) + n * DAY);
/** A local calendar day as YYYY-MM-DD. */
export const localDayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Check-in days that count toward the next box (after the last claimed box), sorted and unique. */
export function cycleDays(s: CheckinState): string[] {
  return [...new Set(s.days.filter(isDayKey))].filter((d) => !s.claimed || d > s.claimed).sort();
}

/** Last day of the first run of BOX_STREAK straight days, or null when no box is earned yet. */
export function boxEarnedOn(s: CheckinState): string | null {
  const days = cycleDays(s);
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] === addDays(days[i - 1], 1) ? run + 1 : 1;
    if (run >= BOX_STREAK) return days[i];
  }
  return null;
}

/**
 * Where the student stands today: the straight run ending today or yesterday (0 once a day has been missed),
 * whether today is already checked in, and whether a box is waiting to be opened.
 */
export function checkinStatus(s: CheckinState, today: string) {
  const days = new Set(cycleDays(s));
  const earned = boxEarnedOn(s);
  const checkedToday = s.days.includes(today);
  let end = today;
  if (!days.has(end)) end = addDays(today, -1);
  let run = 0;
  while (days.has(end)) { run++; end = addDays(end, -1); }
  // With a box waiting, show the full row; after it is opened the count starts again from the days after it.
  const progress = earned ? BOX_STREAK : Math.min(run, BOX_STREAK);
  return { run, progress, checkedToday, boxReady: earned !== null, daysToBox: Math.max(0, BOX_STREAK - progress) };
}

/** Add today to the history (keeps the last 60 days). Returns null when today is already there or not allowed. */
export function withCheckin(s: CheckinState, today: string): CheckinState | null {
  if (!isDayKey(today) || s.days.includes(today)) return null;
  const last = [...s.days].sort().at(-1);
  if (last && today < last) return null;
  return { ...s, days: [...s.days, today].sort().slice(-60) };
}

export const isFoodId = (f: unknown): f is string => typeof f === "string" && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(f);

/** Remember the snack picked on a checked-in day. The first snack of a day stays; days that fell out of the history are dropped. */
export function withSnack(s: CheckinState, day: string, food: string): CheckinState | null {
  if (!isFoodId(food) || !s.days.includes(day) || s.foods?.[day]) return null;
  const foods = Object.fromEntries(Object.entries({ ...s.foods, [day]: food }).filter(([d]) => s.days.includes(d)));
  return { ...s, foods };
}
