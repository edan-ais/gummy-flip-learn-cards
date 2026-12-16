import { describe, expect, it } from "vitest";
import { speechWords, wordAtOffset, playbackWord } from "./flashcard-speech";

describe("Flashcard spoken-word tracking", () => {
  it("highlights the word at each speech boundary, including punctuation and line breaks", () => {
    const text = "The cell,\n  makes energy.";
    expect(speechWords(text).map((word) => word.text)).toEqual(["The", "cell,", "makes", "energy."]);
    expect(wordAtOffset(text, 0)).toBe(0);
    expect(wordAtOffset(text, 4)).toBe(1);
    expect(wordAtOffset(text, 12)).toBe(2);
    expect(wordAtOffset(text, 18)).toBe(3);
  });
  it("tracks recorded audio from the first to the final word without truncating text", () => {
    expect(playbackWord("Read every word.", 0, 5)).toBe(0);
    expect(playbackWord("Read every word.", 4.99, 5)).toBe(2);
    expect(playbackWord("Read every word.", 0, NaN)).toBe(-1);
  });
});
import { topics, locateWord, clipTexts } from "./chunk-text";
import { wordFraction, playbackWord as wordAt } from "./flashcard-speech";

describe("jumping inside an episode", () => {
  const text = Array.from({ length: 12 }, (_, i) => `${i % 3 === 0 ? "Next," : "Here"} is part ${i} of the lesson with enough words to count as a real paragraph for the test today.`).join("\n\n");

  it("splits an episode into a few topics that start at the first word", () => {
    const list = topics(text);
    expect(list.length).toBeGreaterThan(1);
    expect(list.length).toBeLessThanOrEqual(6);
    expect(list[0]?.word).toBe(0);
    expect(list.map((t) => t.word)).toEqual([...list.map((t) => t.word)].sort((a, b) => a - b));
  });

  it("finds the clip and word a topic starts on", () => {
    const clips = clipTexts(text, 300, 0);
    const all = text.split(/\s+/);
    for (const t of topics(text)) {
      const spot = locateWord(clips, t.word);
      expect((clips[spot.part] ?? "").split(/\s+/)[spot.index]).toBe(all[t.word]);
    }
  });

  it("seeks to the word that was tapped", () => {
    const clip = "Mitochondria make energy called ATP, through cellular respiration.";
    for (let i = 0; i < 8; i++) expect(wordAt(clip, wordFraction(clip, i) * 30, 30)).toBe(i);
  });
});

import { typedWordSpot, wordSlice } from "./flashcard-speech";
describe("reading each word as it is typed", () => {
  const text = "The mitochondria is the powerhouse of the cell. It makes energy.";
  it("finds the typed word inside the right clip", () => {
    const clips = ["The mitochondria is the powerhouse of the cell.", "It makes energy."];
    expect(typedWordSpot(text, clips, text.indexOf("powerhouse"))).toMatchObject({ part: 0, index: 4 });
    expect(typedWordSpot(text, clips, text.indexOf("makes"))).toMatchObject({ part: 1, index: 1 });
  });
  it("plays only that word: slices follow each other in order and stay inside the clip", () => {
    const a = wordSlice(text, 1, 6), b = wordSlice(text, 2, 6);
    expect(a[0]).toBeLessThan(a[1]);
    expect(b[0]).toBeGreaterThan(a[0]);
    expect(wordSlice(text, 10, 6)[1]).toBe(6);
  });
});
