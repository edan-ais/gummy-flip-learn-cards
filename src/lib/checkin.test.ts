import { describe, expect, it } from "vitest";
import { BOX_PRIZES, BOX_STREAK, boxExpected, boxWorstCaseUsd, checkinStatus, pickPrize, withCheckin, withSnack, boxEarnedOn, type CheckinState } from "./checkin";
import { FREE_BUDGET_USD_PER_STUDENT } from "./gems";

const st = (days: string[], claimed: string | null = null): CheckinState => ({ days, claimed, boxes: [] });
const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(start + "T00:00:00Z") + i * 86400000).toISOString().slice(0, 10));

describe("check-in streak", () => {
  it("counts a straight run ending today", () => {
    expect(checkinStatus(st(run("2026-12-01", 3)), "2026-12-03")).toMatchObject({ run: 3, checkedToday: true, boxReady: false, daysToBox: 4 });
  });
  it("keeps the streak alive until the end of the next day", () => {
    expect(checkinStatus(st(run("2026-12-01", 3)), "2026-12-04")).toMatchObject({ run: 3, checkedToday: false });
  });
  it("resets after a missed day", () => {
    expect(checkinStatus(st(run("2026-12-01", 3)), "2026-12-05")).toMatchObject({ run: 0, progress: 0 });
  });
  it("earns a box on day 7 and not before", () => {
    expect(boxEarnedOn(st(run("2026-12-01", 6)))).toBeNull();
    expect(boxEarnedOn(st(run("2026-12-01", 7)))).toBe("2026-12-07");
  });
  it("a gap restarts the count toward a box", () => {
    expect(boxEarnedOn(st([...run("2026-12-01", 4), ...run("2026-12-06", 4)]))).toBeNull();
  });
  it("after opening, the count starts again from the next day", () => {
    const s = st([...run("2026-12-01", 7), "2026-12-08"], "2026-12-07");
    expect(checkinStatus(s, "2026-12-08")).toMatchObject({ run: 1, boxReady: false });
  });
  it("a waiting box survives a missed day", () => {
    expect(checkinStatus(st(run("2026-12-01", 7)), "2026-12-12")).toMatchObject({ boxReady: true, progress: BOX_STREAK });
  });
  it("only one check-in per day, never backwards", () => {
    expect(withCheckin(st(["2026-12-05"]), "2026-12-05")).toBeNull();
    expect(withCheckin(st(["2026-12-05"]), "2026-12-04")).toBeNull();
    expect(withCheckin(st(["2026-12-05"]), "2026-12-06")?.days).toEqual(["2026-12-05", "2026-12-06"]);
  });
});

describe("mystery box prizes", () => {
  it("odds add up to 100", () => {
    expect(BOX_PRIZES.reduce((n, p) => n + p.weight, 0)).toBe(100);
  });
  it("covers every roll", () => {
    expect(pickPrize(0)).toBe(3);
    expect(pickPrize(0.999999)).toBe(20);
  });
  it("an average box is about one study set and stays inside the free budget", () => {
    expect(boxExpected()).toBeGreaterThan(4);
    expect(boxExpected()).toBeLessThan(8);
    expect(boxWorstCaseUsd()).toBeLessThan(FREE_BUDGET_USD_PER_STUDENT / 4);
  });
});

describe("snack of the day", () => {
  it("remembers the snack picked on a checked-in day", () => {
    expect(withSnack(st(["2026-12-01"]), "2026-12-01", "apple")?.foods).toEqual({ "2026-12-01": "apple" });
  });
  it("keeps the first snack of a day and ignores days that were not checked in", () => {
    const s = { ...st(["2026-12-01"]), foods: { "2026-12-01": "apple" } };
    expect(withSnack(s, "2026-12-01", "carrot")).toBeNull();
    expect(withSnack(st(["2026-12-01"]), "2026-12-02", "apple")).toBeNull();
  });
});
