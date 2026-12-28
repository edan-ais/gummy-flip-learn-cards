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
  it("sends a text page with a sizeable picture to AI so diagram information is not dropped", () => {
    expect(pageReadsAsText({ text: para, bigImage: true })).toBe(false);
  });
  it("uses the library text only when every page reads as text", () => {
    expect(pdfAsText([{ text: para, bigImage: false }, { text: "", bigImage: false }, { text: para, bigImage: false }])).toContain("Mitosis");
    expect(pdfAsText([{ text: para, bigImage: false }, { text: "", bigImage: true }])).toBeNull();
    expect(pdfAsText([])).toBeNull();
  });
});

import { combinePdfPages } from './pdf-pages';
describe('mixed PDF order', () => {
  it('keeps library text and inserts only the scanned pages in their original positions', () => {
    expect(combinePdfPages(['Text one', null, 'Text three', null], ['Scan two', 'Scan four'])).toBe('Text one\n\nScan two\n\nText three\n\nScan four');
  });
  it('does not silently accept a missing scanned page', () => {
    expect(() => combinePdfPages(['Text one', null, null], ['Only one scan'])).toThrow('Some PDF pages');
  });
});
