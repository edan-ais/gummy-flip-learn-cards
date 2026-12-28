import { describe, expect, it } from "vitest";
import { voiceKey } from "./chunk-text";

describe("saved voice clips", () => {
  it("shares one clip for text that sounds the same", () => {
    expect(voiceKey("What’s  the “powerhouse”\n of the cell? ")).toBe(voiceKey("What's the \"powerhouse\" of the cell?"));
  });
  it("keeps clean text filed where it already was", () => {
    const t = "Mitosis has four phases. Name them.";
    expect(voiceKey(t)).toBe(t);
  });
  it("keeps separate clips when punctuation changes how it is read", () => {
    expect(voiceKey("It divides.")).not.toBe(voiceKey("It divides?"));
  });
});
