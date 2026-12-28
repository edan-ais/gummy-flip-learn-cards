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

/**
 * What a saved voice clip is filed under. Text that sounds the same (extra spaces, curly or straight
 * quotes, long or short dashes) shares one clip; punctuation that changes how a line is read stays.
 */
export function voiceKey(text: string) {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

/** The words spoken in each clip. When the saved clips don't match a fresh split, the words are shared out evenly. */
export function clipTexts(text: string, max: number, clips: number) {
  const chunks = chunkText(text, max);
  if (clips <= 0 || chunks.length === clips) return chunks;
  const words = text.split(/\s+/).filter(Boolean);
  const per = Math.ceil(words.length / clips);
  return Array.from({ length: clips }, (_, i) => words.slice(i * per, (i + 1) * per).join(" "));
}

export type Topic = { title: string; word: number };
const CUE = /^["“']?(first|second|third|next|now|then|finally|last|after that|pause|quick|time to|let's|let us|okay|one more|ready)\b/i;
const count = (t: string) => t.split(/\s+/).filter(Boolean).length;
const label = (t: string) => {
  const first = (t.split(/(?<=[.!?:])\s+/)[0] ?? t).replace(/^["“”']+|["“”']+$/g, "").trim();
  return first.length > 46 ? `${first.slice(0, 44).trimEnd()}…` : first;
};

/** Splits narration into a few topics a listener can jump between. `word` is where the topic starts, counted in words from the start. */
export function topics(text: string, max = 6): Topic[] {
  let units = text.split(/\n+/).map((u) => u.trim()).filter(Boolean);
  if (units.length < 4) units = text.split(/(?<=[.!?])\s+|\n+/).map((u) => u.trim()).filter(Boolean);
  const min = Math.max(40, Math.ceil(count(text) / max));
  const soft = Math.max(25, Math.ceil(min / 2));
  const out: Topic[] = [];
  let at = 0;
  let size = 0;
  for (const u of units) {
    if (!out.length || (out.length < max && (size >= min || (size >= soft && CUE.test(u))))) {
      out.push({ title: label(u), word: at });
      size = 0;
    }
    const n = count(u);
    size += n;
    at += n;
  }
  return out;
}

/** Which clip a word (counted from the start of the narration) falls in, and its place inside that clip. */
export function locateWord(clips: string[], word: number) {
  let start = 0;
  for (let part = 0; part < clips.length; part++) {
    const n = count(clips[part] ?? "");
    if (word < start + n || part === clips.length - 1) return { part, index: Math.max(0, Math.min(n - 1, word - start)) };
    start += n;
  }
  return { part: 0, index: 0 };
}
