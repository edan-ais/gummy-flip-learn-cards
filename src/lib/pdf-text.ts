import { pdfAsText, type PdfPage } from "./pdf-pages";

type TextItem = { str?: string; hasEOL?: boolean };
type PdfLib = {
  OPS: Record<string, number>;
  getDocument: (src: { data: Uint8Array }) => {
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{
        getTextContent: () => Promise<{ items: TextItem[] }>;
        getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[] }>;
      }>;
    }>;
    destroy: () => Promise<void>;
  };
};

const BIG_IMAGE_PIXELS = 300 * 300;

/** Reads every page's own text and notes whether the page carries a sizeable picture. */
export async function readPdfPages(lib: PdfLib, data: Uint8Array): Promise<PdfPage[]> {
  const task = lib.getDocument({ data });
  const doc = await task.promise;
  try {
    const paint = new Set([lib.OPS["paintImageXObject"], lib.OPS["paintInlineImageXObject"], lib.OPS["paintImageXObjectRepeat"]]);
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      let text = "";
      for (const it of items) {
        text += it.str ?? "";
        if (it.hasEOL) text += "\n";
      }
      const ops = await page.getOperatorList();
      const bigImage = ops.fnArray.some((fn, i) => {
        if (!paint.has(fn)) return false;
        const args = ops.argsArray[i];
        const w = Array.isArray(args) && typeof args[1] === "number" ? args[1] : null;
        const h = Array.isArray(args) && typeof args[2] === "number" ? args[2] : null;
        // An image whose size is unknown counts as big, so a scan is never mistaken for text.
        return w === null || h === null || w * h >= BIG_IMAGE_PIXELS;
      });
      pages.push({ text: text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n"), bigImage });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/**
 * Browser only. The text of a PDF that already holds its words, read on the device at no AI cost;
 * null when any page is a scan or picture, or the file cannot be opened, so the AI reader takes it.
 */
export async function extractPdfText(file: Blob): Promise<string | null> {
  try {
    const [lib, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfAsText(await readPdfPages(lib as unknown as PdfLib, new Uint8Array(await file.arrayBuffer())));
  } catch {
    return null;
  }
}

/** Original page text in order, plus a PDF holding only pages that need AI reading. */
export async function splitPdfForReading(file: File): Promise<{ text: string; readFile: File | null; pages: (string | null)[] | null }> {
  try {
    const [lib, worker, { PDFDocument }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), import('pdf-lib')]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const found = await readPdfPages(lib as unknown as PdfLib, bytes.slice());
    const { pageReadsAsText } = await import('./pdf-pages');
    const pages = found.map(p => pageReadsAsText(p) ? p.text : null);
    const missing = pages.flatMap((t, i) => t === null ? [i] : []);
    if (!missing.length) return { text: pages.join('\n\n'), readFile: null, pages: null };
    // A wholly scanned PDF needs no derived copy. Preserve its original vector quality.
    if (missing.length === pages.length) return { text: '', readFile: file, pages: null };
    const source = await PDFDocument.load(bytes);
    const selected = await PDFDocument.create();
    for (const page of await selected.copyPages(source, missing)) selected.addPage(page);
    const subset = await selected.save();
    return { text: '', readFile: new File([subset as Uint8Array<ArrayBuffer>], file.name, { type: 'application/pdf' }), pages };
  } catch {
    // Unsupported PDFs stay whole; never silently drop pages.
    return { text: '', readFile: file, pages: null };
  }
}
