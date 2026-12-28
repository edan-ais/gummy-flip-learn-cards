import { supabase } from "@/integrations/supabase/client";
import { shrinkImage } from "./shrink-image";

/** Fingerprint of a file's bytes, used to spot the same upload again. */
export async function hashFile(f: Blob) {
  const d = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The one way every upload screen gets a file ready: photos are shrunk first, then fingerprinted. */
export async function prepareFile(f: File) {
  const file = f.type.startsWith("image/") ? await shrinkImage(f) : f;
  return { file, hash: await hashFile(file) };
}

const isDocx = (f: File) => f.name.toLowerCase().endsWith(".docx");
const isText = (f: File) => f.type.startsWith("text/") || /\.(txt|md)$/i.test(f.name);

/**
 * The words in a file, read on the device at no AI cost: Word and text files, PDFs that already
 * hold their words, and anything this student uploaded before (matched by fingerprint, and only
 * among rows this student can read). Empty when the AI reader is needed (scans, photos).
 */
export async function readLocally(f: File, hash: string): Promise<string> {
  if (isDocx(f)) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
  }
  if (isText(f)) return f.text();
  if (f.type === "application/pdf") {
    const text = await (await import("./pdf-text")).extractPdfText(f);
    if (text) return text;
  }
  const { data } = await supabase.from("materials").select("extracted_text").eq("file_hash", hash).neq("extracted_text", "").limit(1);
  return data?.[0]?.extracted_text ?? "";
}
