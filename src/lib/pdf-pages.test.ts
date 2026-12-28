import { describe, expect, it } from "vitest";
import { pageReadsAsText, pdfAsText } from "./pdf-pages";

const para = "Mitosis is the process where one cell divides into two identical cells. ".repeat(5);

describe("reading PDFs without AI", () => {
  it("reads a page of real text without AI", () => {
    expect(pageReadsAsText({ text: para, bigImage: false })).toBe(true);
  });
  it("sends a scanned page with no text to the AI reader", () => {
    expect(pageReadsAsText({ text: "", bigImage: true })).toBe(false);
  });
  it("sends a picture page with only a few labels to the AI reader", () => {
    expect(pageReadsAsText({ text: "Figure 3. The cell cycle, shown as a wheel", bigImage: true })).toBe(false);
  });
  it("sends a page with a gibberish text layer to the AI reader", () => {
    expect(pageReadsAsText({ text: "□□□ ▯▯▯ ~~~ ||| ··· □□□ ▯▯▯ ~~~ ||| ··· □□□ ▯▯▯ ~~~ ||| ···", bigImage: false })).toBe(false);
  });
  it("keeps a text page that also has a picture", () => {
    expect(pageReadsAsText({ text: para, bigImage: true })).toBe(true);
  });
  it("uses the library text only when every page reads as text", () => {
    expect(pdfAsText([{ text: para, bigImage: false }, { text: "", bigImage: false }, { text: para, bigImage: true }])).toContain("Mitosis");
    expect(pdfAsText([{ text: para, bigImage: false }, { text: "", bigImage: true }])).toBeNull();
    expect(pdfAsText([])).toBeNull();
  });
});
