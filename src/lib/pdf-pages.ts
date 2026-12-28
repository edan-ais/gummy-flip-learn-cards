/** What the PDF reader found on one page. */
export type PdfPage = { text: string; bigImage: boolean };

const solid = (t: string) => t.replace(/\s+/g, "");

/**
 * True when a page's own text can be trusted as the whole page, so no AI is needed to read it.
 * A page that is mostly a picture (a scan, a photo, a diagram with a few labels) or whose text
 * layer is gibberish goes to the AI reader instead, so nothing on it is lost.
 */
export function pageReadsAsText(p: PdfPage) {
  const s = solid(p.text);
  if (!s.length) return !p.bigImage; // a blank page has nothing to read
  if (s.length < 40) return false;
  const wordish = (s.match(/[\p{L}\p{N}]/gu) ?? []).length;
  if (wordish / s.length < 0.6) return false;
  if (p.bigImage && s.length < 250) return false;
  return true;
}

/** The whole document as text when every page reads as text; null when any page needs the AI reader. */
export function pdfAsText(pages: PdfPage[]) {
  if (!pages.length || !pages.every(pageReadsAsText)) return null;
  const text = pages.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
  return text.length ? text : null;
}
