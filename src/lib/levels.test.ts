import { describe, expect, it } from "vitest";
import { LEVELS, levelFor } from "./levels";
import { questsFor } from "./quests";

describe("study levels", () => {
  it("bands by age, with no age treated as college", () => {
    expect([5, 13, 14, 17, 18, 40].map(levelFor)).toEqual(["middle", "middle", "high", "high", "college", "college"]);
    expect([null, undefined, "", "abc"].map(levelFor)).toEqual(["college", "college", "college", "college"]);
  });
  it("gives each level its own goal and review quests", () => {
    expect([LEVELS.middle.dailyGoal, LEVELS.high.dailyGoal, LEVELS.college.dailyGoal]).toEqual([10, 15, 20]);
    const reviews = (level: "middle" | "high" | "college") => questsFor(level).filter((q) => q.id.startsWith("reviews")).map((q) => [q.name, q.goal]);
    expect(reviews("middle")).toEqual([["Review 5 cards", 5], ["Review 20 cards", 20]]);
    expect(reviews("college")).toEqual([["Review 10 cards", 10], ["Review 50 cards", 50]]);
  });
});
