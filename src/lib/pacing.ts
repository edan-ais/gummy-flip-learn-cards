import { mastery, studyOrder, type ReviewState } from "./srs";

export type PlanKind = "test" | "exam" | "homework";
export type Plan = { kind: PlanKind; due_date: string | null };

/** Cram when the due date is this many days away or fewer. */
export const CRAM_DAYS = 3;

/**
 * What each kind of due date asks for.
 * cram: days out when the plan switches to "finish what isn't known yet".
 * reserve: days kept at the end for review only, with no new cards.
 * reps / interval: how well a card must be remembered to count as known.
 */
export const KIND_RULES: Record<PlanKind, { cram: number; reserve: number; reps: number; interval: number }> = {
  homework: { cram: 1, reserve: 0, reps: 1, interval: 0 },
  test: { cram: 2, reserve: 1, reps: 2, interval: 1 },
  exam: { cram: CRAM_DAYS, reserve: 2, reps: 2, interval: 3 },
};
const rulesFor = (kind: PlanKind | undefined) => KIND_RULES[kind ?? "exam"] ?? KIND_RULES.exam;

export function daysLeft(due: string | null, now = new Date()) {
  if (!due) return null;
  const [y, m, d] = due.split("-").map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const left = Math.round((Date.UTC(y!, m! - 1, d!) - today) / 86_400_000);
  // A date that has passed no longer shapes the plan.
  return left < 0 ? null : left;
}

export type Pace =
  | { mode: "open" }
  | { mode: "cram"; days: number; kind?: PlanKind }
  | { mode: "spread"; days: number; newPerDay: number };

/**
 * Close deadline: cram the material you don't know yet, fast.
 * Far deadline: take new material in daily sets, leaving the last days for review.
 */
export function pace(due: string | null, newCount: number, now = new Date(), kind: PlanKind = "exam"): Pace {
  const days = daysLeft(due, now);
  if (days === null) return { mode: "open" };
  const rule = rulesFor(kind);
  if (days <= rule.cram) return { mode: "cram", days };
  const learningDays = Math.max(1, days - rule.reserve);
  return { mode: "spread", days, newPerDay: Math.max(3, Math.ceil(newCount / learningDays)) };
}

/** Study order shaped by the student's deadline. */
export function pacedOrder<T extends { id: string; position: number }>(
  items: T[],
  states: Map<string, ReviewState>,
  spaced: boolean,
  p: Pace,
  now = new Date(),
) {
  const base = studyOrder(items, states, spaced, now);
  if (p.mode === "cram") {
    const known = (i: T) => (p.kind ? knownFor(states.get(i.id), p.kind) : mastery(states.get(i.id)) === "known");
    return [...base.filter((i) => !known(i)), ...base.filter(known)];
  }
  if (p.mode === "spread") {
    let n = 0;
    return base.filter((i) => states.has(i.id) || n++ < p.newPerDay);
  }
  return base;
}

export function paceLabel(p: Pace) {
  if (p.mode === "cram") return p.days === 0 ? "Due today · focus on what's not known yet" : `${p.days} day${p.days === 1 ? "" : "s"} left · focus on what's not known yet`;
  if (p.mode === "spread") return `${p.days} days left · ${p.newPerDay} new a day, plus review`;
  return "Add a due date to get a study plan";
}

/** Cards on today's plate for a class: everything due, plus today's share of new cards for the deadline (or up to the daily goal with no deadline). */
export function todayCount(p: Pace, due: number, newCount: number, dailyGoal: number) {
  const fresh = p.mode === "cram" ? newCount : p.mode === "spread" ? Math.min(newCount, p.newPerDay) : Math.min(newCount, Math.max(0, dailyGoal - due));
  return due + fresh;
}

/** Known well enough for this kind of due date. */
export function knownFor(s: ReviewState | undefined, kind: PlanKind) {
  const rule = rulesFor(kind);
  return !!s && s.reps >= rule.reps && s.interval_days >= rule.interval;
}

const sameDay = (iso: string | undefined, now: Date) => {
  if (!iso) return false;
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
};

export type LessonPlan = { pace: Pace; today: number; due: number; fresh: number; newToday: number; known: number; total: number; daysLeft: number | null };

/**
 * The lesson plan for one class, right now. The due date, the kind of work and the daily card count all shape it:
 * - known: counted by the kind's rule (homework is lighter than a test, a test lighter than an exam);
 * - due: cards whose review time has come, plus, once the due date is close, every card not known yet;
 * - newToday: today's share of unseen cards so they are all met before the review days, never fewer than the daily count leaves room for;
 * - today: what is left to do today (due + newToday).
 * Recomputed from the clock, so the numbers move on their own as the due date gets closer.
 */
export function lessonPlan<T extends { id: string }>(
  items: T[],
  states: Map<string, ReviewState>,
  plan: Plan,
  dailyGoal: number,
  doneToday = 0,
  now = new Date(),
): LessonPlan {
  let fresh = 0, known = 0, dueNow = 0, weakLater = 0, met = 0;
  for (const i of items) {
    const s = states.get(i.id);
    if (!s) { fresh++; continue; }
    const ok = knownFor(s, plan.kind);
    if (ok) known++;
    if (new Date(s.due_at) <= now) dueNow++;
    else if (!ok) weakLater++;
    // First met today: touched today and still at the very start of its schedule.
    if (sameDay(s.updated_at, now) && s.reps + s.lapses <= 2 && s.interval_days <= 4) met++;
  }
  const p = pace(plan.due_date, fresh + met, now, plan.kind);
  const due = p.mode === "cram" ? dueNow + weakLater : dueNow;
  const room = Math.max(0, dailyGoal - due - Math.max(0, doneToday - met));
  const quota = p.mode === "cram" ? fresh + met : p.mode === "spread" ? Math.max(p.newPerDay, room) : room;
  const newToday = Math.min(fresh, Math.max(0, quota - met));
  const shaped: Pace = p.mode === "spread" ? { ...p, newPerDay: newToday } : p.mode === "cram" ? { ...p, kind: plan.kind } : p;
  return { pace: shaped, today: due + newToday, due, fresh, newToday, known, total: items.length, daysLeft: daysLeft(plan.due_date, now) };
}
