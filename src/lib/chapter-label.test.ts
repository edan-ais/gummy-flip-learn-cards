import { describe, expect, it } from "vitest";
import { chapterGroups } from "./chapter-label";

describe("chapter menu", () => {
  it("lists each chapter once and keeps every section under it", () => {
    const groups = chapterGroups([
      { id: "a", title: "The Flow of Food · Cooking" },
      { id: "b", title: "Pests" },
      { id: "c", title: "The Flow of Food · Cooling" },
      { id: "d", title: "the flow of food (continued)" },
    ]);
    expect(groups.map((g) => g.name)).toEqual(["The Flow of Food", "Pests"]);
    expect([...groups[0]!.ids]).toEqual(["a", "c", "d"]);
  });
});
