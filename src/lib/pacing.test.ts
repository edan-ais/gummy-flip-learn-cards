import { describe, expect, it } from "vitest";
import { pace, pacedOrder } from "./pacing";

const now = new Date("2026-10-19T12:00:00");
const items = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, position: i }));

describe("deadline pacing", () => {
  it("3 days out is cram mode", () => {
    expect(pace("2026-10-22", 30, now).mode).toBe("cram");
  });
  it("12 days out spreads 30 new cards into sets of 3 a day", () => {
    expect(pace("2026-10-31", 30, now)).toEqual({ mode: "spread", days: 12, newPerDay: 3 });
  });
  it("spread mode only shows today's set of new cards", () => {
    expect(pacedOrder(items, new Map(), true, pace("2026-10-31", 30, now), now)).toHaveLength(3);
  });
  it("cram mode keeps every card", () => {
    expect(pacedOrder(items, new Map(), true, pace("2026-10-20", 30, now), now)).toHaveLength(30);
  });
});

import { todayCount } from "./pacing";
describe("today's cards", () => {
  it("cram takes every new card, spread takes the daily set, no deadline fills the daily goal", () => {
    expect(todayCount({ mode: "cram", days: 2 }, 2, 44, 20)).toBe(46);
    expect(todayCount({ mode: "spread", days: 10, newPerDay: 6 }, 2, 44, 20)).toBe(8);
    expect(todayCount({ mode: "open" }, 2, 44, 20)).toBe(20);
    expect(todayCount({ mode: "open" }, 25, 44, 20)).toBe(25);
  });
});

import { lessonPlan } from "./pacing";
describe("lesson plan", () => {
  const cards = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, position: i }));
  const st = (id: string, reps: number, interval_days: number, dueInDays: number) =>
    [id, { item_id: id, ease: 2.5, interval_days, reps, lapses: 0, due_at: new Date(now.getTime() + dueInDays * 86_400_000).toISOString(), updated_at: "2026-10-10T12:00:00" as string }] as const;
  // 10 seen: 4 remembered once (not due), 4 remembered well (not due), 2 due now. 30 unseen.
  const states = new Map([
    ...["c0", "c1", "c2", "c3"].map((id) => st(id, 1, 1, 1)),
    ...["c4", "c5", "c6", "c7"].map((id) => st(id, 3, 6, 5)),
    ...["c8", "c9"].map((id) => st(id, 0, 0, -1)),
  ]);
  const plan = (kind: "exam" | "test" | "homework", due_date: string | null) => lessonPlan(cards, states, { kind, due_date }, 20, 0, now);

  it("the kind of work changes what counts as known", () => {
    expect(plan("homework", null).known).toBe(8);
    expect(plan("exam", null).known).toBe(4);
  });
  it("the daily card count changes today's number", () => {
    expect(lessonPlan(cards, states, { kind: "exam", due_date: null }, 10, 0, now).today).toBe(10);
    expect(lessonPlan(cards, states, { kind: "exam", due_date: null }, 30, 0, now).today).toBe(30);
  });
  it("a closer due date asks for more today", () => {
    const far = plan("exam", "2026-11-28").today;
    const near = plan("exam", "2026-10-27").today;
    const cram = plan("exam", "2026-10-21");
    expect(near).toBeGreaterThanOrEqual(far);
    // Cram: everything not known yet is due, and every unseen card is on today's plate.
    expect(cram.due).toBe(6);
    expect(cram.today).toBe(36);
    expect(cram.today).toBeGreaterThan(near);
  });
  it("homework crams later than an exam with the same due date", () => {
    expect(plan("exam", "2026-10-22").pace.mode).toBe("cram");
    expect(plan("homework", "2026-10-22").pace.mode).toBe("spread");
  });
  it("cards first met today come off today's number", () => {
    const met = new Map(states);
    met.set("c10", { item_id: "c10", ease: 2.5, interval_days: 1, reps: 1, lapses: 0, due_at: new Date(now.getTime() + 86_400_000).toISOString(), updated_at: now.toISOString() });
    const before = lessonPlan(cards, states, { kind: "exam", due_date: "2026-10-27" }, 5, 0, now);
    const after = lessonPlan(cards, met, { kind: "exam", due_date: "2026-10-27" }, 5, 1, now);
    expect(after.today).toBe(before.today - 1);
  });
});
