export type PracticeQuestion = { id: string; q: string; a: string; section_id: string | null; wrong_answers?: string[] | null };
export type PracticeItem = PracticeQuestion & { choices: string[] };
const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

export function shuffleChoices<T>(items: T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a !== undefined && b !== undefined) { result[i] = b; result[j] = a; }
  }
  return result;
}

/** Keep up to three distinct wrong choices that are not the real answer. */
export function cleanWrongAnswers(answer: string, wrong: string[]): string[] {
  const seen = new Set([normalize(answer)]);
  const out: string[] = [];
  for (const raw of wrong) {
    const text = raw.trim();
    const key = normalize(text);
    if (!key || seen.has(key) || /^(all|none) of (the|these)/i.test(text)) continue;
    seen.add(key);
    out.push(text);
    if (out.length === 3) break;
  }
  return out;
}

/** Questions that still need their wrong choices written. */
export const needsChoices = (question: PracticeQuestion) => !question.wrong_answers?.length;

/** Saved AI-written wrong choices first; answers from the rest of the set only fill gaps. */
export function practiceChoices(question: PracticeQuestion, pool: PracticeQuestion[], random = Math.random): string[] {
  const saved = cleanWrongAnswers(question.a, question.wrong_answers ?? []);
  if (saved.length === 3) return shuffleChoices([question.a.trim(), ...saved], random);
  const seen = new Set([normalize(question.a), ...saved.map(normalize)]);
  const candidates = shuffleChoices(pool.filter(q => q.id !== question.id), random)
    .sort((a, b) => Number(b.section_id === question.section_id) - Number(a.section_id === question.section_id));
  const alternatives: string[] = [...saved];
  for (const candidate of candidates) {
    const text = candidate.a.trim();
    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    alternatives.push(text);
    if (alternatives.length === 3) break;
  }
  if (!alternatives.length) alternatives.push("None of these answers.");
  return shuffleChoices([question.a.trim(), ...alternatives], random);
}

export type PracticeRun = {
  items: PracticeItem[];
  index: number;
  round: number;
  total: number;
  mastered: string[];
  results: Record<string, boolean>;
  firstScore: number | null;
};

export function startPractice(items: PracticeItem[]): PracticeRun {
  return { items, index: 0, round: 1, total: items.length, mastered: [], results: {}, firstScore: null };
}

/** Resolve only the reached question; later questions and saved choices never trigger work. */
export async function preparePracticeQuestion(
  run: PracticeRun,
  write: (question: PracticeItem) => Promise<string[] | null>,
  pool: PracticeQuestion[],
): Promise<PracticeRun> {
  const item = run.items[run.index];
  if (!item || !needsChoices(item) || item.choices.length) return run;
  const wrong = await write(item);
  const ready = wrong?.length ? { ...item, wrong_answers: wrong } : item;
  return { ...run, items: run.items.map((q, i) => i === run.index ? { ...ready, choices: practiceChoices(ready, pool) } : q) };
}

export function answerPractice(run: PracticeRun, choice: string): PracticeRun {
  const item = run.items[run.index];
  if (!item || run.results[item.id] !== undefined || !item.choices.includes(choice)) return run;
  const correct = choice === item.a.trim();
  return {
    ...run,
    mastered: correct && !run.mastered.includes(item.id) ? [...run.mastered, item.id] : run.mastered,
    results: { ...run.results, [item.id]: correct },
  };
}

export const missedPractice = (run: PracticeRun) => run.items.filter(item => run.results[item.id] === false);
export const roundFinished = (run: PracticeRun) => run.items.length > 0 && run.items.every(item => run.results[item.id] !== undefined);
export const practiceComplete = (run: PracticeRun) => run.total > 0 && run.mastered.length === run.total;

export function advancePractice(run: PracticeRun): PracticeRun {
  const item = run.items[run.index];
  if (!item || run.results[item.id] === undefined) return run;
  if (run.index < run.items.length - 1) return { ...run, index: run.index + 1 };
  return { ...run, firstScore: run.firstScore ?? Object.values(run.results).filter(Boolean).length };
}

export function retryPractice(run: PracticeRun, random = Math.random): PracticeRun {
  if (!roundFinished(run) || practiceComplete(run)) return run;
  return {
    ...run,
    items: missedPractice(run).map(item => ({ ...item, choices: shuffleChoices(item.choices, random) })),
    index: 0,
    round: run.round + 1,
    results: {},
    firstScore: run.firstScore ?? Object.values(run.results).filter(Boolean).length,
  };
}

/** A test in progress, kept so the student can leave and return to the same place. */
export type SavedPractice = { run: PracticeRun; summary: boolean };

/** Bring back a saved test only when it is unfinished and every question in it still exists unchanged. */
export function restorePractice(saved: unknown, questions: PracticeQuestion[]): SavedPractice | null {
  const state = saved as Partial<SavedPractice> | null;
  const run = state?.run;
  if (!run || !Array.isArray(run.items) || !run.items.length || !Array.isArray(run.mastered) || typeof run.results !== "object" || !run.results) return null;
  if (!Number.isInteger(run.index) || run.index < 0 || run.index >= run.items.length || !(run.total >= run.items.length)) return null;
  const current = new Map(questions.map(q => [q.id, q]));
  const items: PracticeItem[] = [];
  for (const item of run.items) {
    const live = current.get(item?.id);
    if (!live || !Array.isArray(item.choices) || live.a.trim() !== item.a.trim()) return null;
    if (item.choices.length && !item.choices.includes(live.a.trim())) return null;
    items.push({ ...item, q: live.q, wrong_answers: live.wrong_answers ?? item.wrong_answers ?? null });
  }
  const restored = { ...run, items };
  if (practiceComplete(restored)) return null;
  return { run: restored, summary: state?.summary === true && roundFinished(restored) };
}
