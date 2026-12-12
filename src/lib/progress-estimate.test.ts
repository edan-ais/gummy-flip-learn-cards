import { describe, expect, it } from "vitest";
import { estimatedFraction, formatRemaining, studySetSeconds } from "./progress-estimate";

describe("progress estimates", () => {
  it("never reaches 100% before the work finishes", () => {
    expect(estimatedFraction(0, 60)).toBe(0);
    expect(estimatedFraction(30, 60)).toBeCloseTo(0.475);
    expect(estimatedFraction(6000, 60)).toBeLessThanOrEqual(0.99);
  });
  it("respects real progress already measured", () => {
    expect(estimatedFraction(0, 60, 0.2)).toBe(0.2);
  });
  it("bigger uploads take longer", () => {
    expect(studySetSeconds([10 * 1024 * 1024])).toBeGreaterThan(studySetSeconds([1024]));
  });
  it("says almost done when time runs out", () => {
    expect(formatRemaining(70, 60)).toBe("Almost done…");
    expect(formatRemaining(0, 120)).toBe("About 2 min left");
  });
});
