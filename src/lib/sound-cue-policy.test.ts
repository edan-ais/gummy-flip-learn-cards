import { describe, expect, it } from "vitest";
import { answerCue, shouldOfferOpener } from "./sound-cue-policy";

describe("StudyLamb sound cue policy", () => {
  it("uses one cue per correct answer and replaces the ding at five and ten", () => {
    expect(Array.from({ length: 12 }, (_, i) => answerCue(i, true).cue)).toEqual([
      "correct", "correct", "correct", "correct", "combo-small", "correct",
      "correct", "correct", "correct", "combo-big", "correct", "correct",
    ]);
  });

  it("does not play a failure sound or carry the combo across a miss", () => {
    const afterMiss = answerCue(9, false);
    expect(afterMiss).toEqual({ run: 0, cue: null });
    expect(answerCue(afterMiss.run, true)).toEqual({ run: 1, cue: "correct" });
  });

  it("offers the launch cue inside the app but not on promotional or legal pages", () => {
    for (const route of ["/auth", "/auth/confirm", "/onboarding", "/courses", "/exam/sample/cards", "/quest", "/settings"]) expect(shouldOfferOpener(route)).toBe(true);
    for (const route of ["/", "/download", "/privacy", "/terms", "/courses-elsewhere"]) expect(shouldOfferOpener(route)).toBe(false);
  });
});
