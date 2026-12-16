/** Splits narration into the clips the narrator records. Shared so the read-along text lines up with each clip. */
export function chunkText(text: string, max = 900) {
  const parts = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + " " + p).length > max && cur) {
      out.push(cur.trim());
      cur = p;
    } else cur += " " + p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** The words spoken in each clip. When the saved clips don't match a fresh split, the words are shared out evenly. */
export function clipTexts(text: string, max: number, clips: number) {
  const chunks = chunkText(text, max);
  if (clips <= 0 || chunks.length === clips) return chunks;
  const words = text.split(/\s+/).filter(Boolean);
  const per = Math.ceil(words.length / clips);
  return Array.from({ length: clips }, (_, i) => words.slice(i * per, (i + 1) * per).join(" "));
}
