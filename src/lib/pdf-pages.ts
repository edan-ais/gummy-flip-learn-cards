/** What the PDF reader found on one page. */
export type PdfPage = { text: string; bigImage: boolean };

const solid = (t: string) => t.replace(/\s+/g, "");

/** Custom-font PDFs can yield shifted letters with control codes where the spaces belong. */
export function looksGarbled(text: string | null) {
  // eslint-disable-next-line no-control-regex
  return (text?.match(/[\u0001-\u0008\u000E-\u001F\uFFFD]/g)?.length ?? 0) > 5;
}

/**
 * True when a page's own text can be trusted as the whole page, so no AI is needed to read it.
 * A page that is mostly a picture (a scan, a photo, a diagram with a few labels) or whose text
 * layer is gibberish goes to the AI reader instead, so nothing on it is lost.
 */
export function pageReadsAsText(p: PdfPage) {
  if (looksGarbled(p.text)) return false;
  const s = solid(p.text);
  if (!s.length) return !p.bigImage; // a blank page has nothing to read
  if (s.length < 40) return false;
  const wordish = (s.match(/[\p{L}\p{N}]/gu) ?? []).length;
  if (wordish / s.length < 0.6) return false;
  if (p.bigImage) return false; // large diagrams can carry facts absent from even a rich text layer
  return true;
}

/** The whole document as text when every page reads as text; null when any page needs the AI reader. */
export function pdfAsText(pages: PdfPage[]) {
  if (!pages.length || !pages.every(pageReadsAsText)) return null;
  const text = pages.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
  return text.length ? text : null;
}

/** Restore library-read and AI-read pages in the original order; reject missing output. */
export function combinePdfPages(pages: (string | null)[], transcribed: string[]) {
  if (transcribed.length !== pages.filter(p => p === null).length) throw new Error('Some PDF pages could not be read. Try again.');
  let at = 0;
  return pages.map(p => p === null ? transcribed[at++] : p).join('\n\n');
}
