import { describe, expect, it } from "vitest";
import { parseFood, parseSeason, pickFoods, type Food } from "./foods";

const f = (p: string) => parseFood(`/x/${p}.png`, p);
const foods: Food[] = ["ramen", "taco", "boba-tea", "nachos", "pumpkin-latte@fall", "moose-eggnog@dec-jan"].map(f);

describe("foods", () => {
  it("parses names and seasons", () => {
    expect(f("cake-pop").label).toBe("Cake pop");
    expect(parseSeason("dec-jan")).toEqual([11, 0]);
    expect(f("pumpkin-latte@fall").months).toEqual([8, 9, 10]);
  });
  it("is stable within a day and varies across days", () => {
    expect(pickFoods("2026-12-06", foods)).toEqual(pickFoods("2026-12-06", foods));
    const sets = new Set(Array.from({ length: 20 }, (_, i) => pickFoods(`2026-03-${String(i + 1).padStart(2, "0")}`, foods).map((x) => x.id).sort().join()));
    expect(sets.size).toBeGreaterThan(3);
  });
  it("mixes in holiday foods only in season", () => {
    expect(pickFoods("2026-12-06", foods).some((x) => x.id.startsWith("moose"))).toBe(true);
    expect(pickFoods("2026-12-06", foods).some((x) => x.id.startsWith("pumpkin"))).toBe(false);
    expect(pickFoods("2026-10-15", foods).some((x) => x.id.startsWith("pumpkin"))).toBe(true);
    expect(pickFoods("2026-07-04", foods).some((x) => x.months)).toBe(false);
    expect(pickFoods("2026-07-04", foods)).toHaveLength(3);
  });
});
