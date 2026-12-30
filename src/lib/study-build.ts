import { z } from "zod";
export const ParseSchema = z.object({
  sections: z.array(
    z.object({
      title: z.string(),
      summary: z.string(),
      cards: z.array(z.object({ q: z.string(), a: z.string() })),
      questions: z.array(z.object({ q: z.string(), a: z.string() })),
    }),
  ),
});

export const PARSE_PROMPT = `You build study materials for students (often kids and teens, some with dyslexia or ADHD) from their uploaded class materials.
Split the material into its natural sections (chapters, units or topics, 2-10 sections, in the order they appear). Title each like "Ch 4 · Development" when chapters exist.
For every section write:
- summary: one plain sentence.
- cards: 6-20 flashcards covering every key idea, definition, person, stage, and example. Questions are short and specific. Answers are 1-4 short, clear sentences in plain words, faithful to the material. Never invent facts.
- questions: 3-10 exam-style practice questions (explain, compare, apply to an example) with model answers.
Use only facts from the material.
Source-of-truth rules:
- Each block is labeled CHAPTER MATERIAL (textbook, slides, teacher handouts) or STUDENT NOTES (the student's own typed, pasted or spoken notes).
- Chapter material is the source of truth. When student notes contradict it, keep only the version the chapter material supports; never put a contradicted claim in the study guide.
- When the same fact appears in many of the student's notes, treat it as high priority: make sure it is covered by cards and questions, and cover it early.`;

const ORGANIZE_PIECE_CHARS = 30_000;

// Same rules as PARSE_PROMPT, but each call sees only one piece of a larger upload.
export const PARSE_PROMPT_PIECE = PARSE_PROMPT.replace(
  "Split the material into its natural sections (chapters, units or topics, 2-10 sections, in the order they appear).",
  "This is one piece of a larger upload. Split this piece into its natural sections (chapters, units or topics, 1-5 sections, in the order they appear).",
);

/** Splits the combined material into pieces of about 30k characters at paragraph breaks, keeping every file. */
export function splitForOrganizing(all: string): string[] {
  if (all.length <= ORGANIZE_PIECE_CHARS) return [all];
  const pieces: string[] = [];
  for (const block of all.split(/\n\n(?=### )/)) {
    if (block.length <= ORGANIZE_PIECE_CHARS) {
      pieces.push(block);
      continue;
    }
    const header = block.split("\n", 1)[0];
    const count = Math.ceil(block.length / ORGANIZE_PIECE_CHARS);
    const target = Math.ceil(block.length / count);
    let rest = block;
    let part = 1;
    while (rest.length > target * 1.25) {
      let cut = rest.lastIndexOf("\n\n", target);
      if (cut < target * 0.5) cut = rest.lastIndexOf("\n", target);
      if (cut < target * 0.5) cut = target;
      pieces.push(part === 1 ? rest.slice(0, cut) : `${header} (continued)\n${rest.slice(0, cut)}`);
      rest = rest.slice(cut).trimStart();
      part++;
    }
    pieces.push(part === 1 ? rest : `${header} (continued)\n${rest}`);
  }
  // Merge tiny neighbors (e.g. short notes) so we don't make a call per snippet.
  const merged: string[] = [];
  for (const p of pieces) {
    const last = merged[merged.length - 1];
    if (last !== undefined && last.length + p.length + 2 <= ORGANIZE_PIECE_CHARS) merged[merged.length - 1] = `${last}\n\n${p}`;
    else merged.push(p);
  }
  return merged;
}


export type BuildInputs = {
  materials: { id: string; name: string; mime: string; extracted_text: string; storage_path: string | null; read_path?: string | null; pdf_pages?: (string | null)[] | null }[];
  notes: { id: string; body: string }[];
  context: { name: string; mime: string; text: string }[];
};
export const studentNotes = (m: { name: string; mime: string }) => m.mime.startsWith("text/") || m.name.startsWith("Pasted notes");
export function newMaterialText(inputs: BuildInputs) {
  return inputs.materials.map(m => `### ${studentNotes(m) ? "STUDENT NOTES" : "CHAPTER MATERIAL"}: ${m.name}\n${m.extracted_text}`)
    .concat(inputs.notes.map(n => `### STUDENT NOTES: personal note\n${n.body}`)).join("\n\n");
}
export function authorityContext(inputs: BuildInputs) {
  // Old inputs are context only, never a request to replace their cards.
  return inputs.context.map(m => `### EXISTING ${studentNotes(m) ? "STUDENT NOTES" : "CHAPTER MATERIAL"}: ${m.name}\n${m.text}`).join("\n\n");
}
export function organizeRequests(inputs: BuildInputs) {
  const context = authorityContext(inputs);
  const pieces = splitForOrganizing(newMaterialText(inputs));
  return pieces.map(piece => ({ instructions: (pieces.length > 1 ? PARSE_PROMPT_PIECE : PARSE_PROMPT) +
    "\nGenerate content ONLY for NEW MATERIAL below. EXISTING MATERIAL is validation context: reject new claims that contradict existing chapters and prioritize new facts repeated in notes. Do not regenerate content solely from existing material. Keep the existing study set unchanged.",
    content: `NEW MATERIAL\n${piece}${context ? `\n\nEXISTING MATERIAL (validation only)\n${context}` : ""}` }));
}

/** A long upload is organized in pieces, so the same section can come back twice: join them. */
export function mergeSections<T extends { title: string; cards: unknown[]; questions: unknown[] }>(sections: T[]): T[] {
  const byTitle = new Map<string, T>();
  for (const s of sections) {
    const key = s.title.replace(/\s*\(continued\)\s*$/i, "").trim().toLowerCase();
    const first = byTitle.get(key);
    if (!first) byTitle.set(key, { ...s, cards: [...s.cards], questions: [...s.questions] });
    else { first.cards.push(...s.cards); first.questions.push(...s.questions); }
  }
  return [...byTitle.values()];
}
