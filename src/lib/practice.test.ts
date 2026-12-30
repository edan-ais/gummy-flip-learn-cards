import { describe, expect, it, vi } from "vitest";
import { preparePracticeQuestion, cleanWrongAnswers, needsChoices, answerPractice, advancePractice, practiceChoices, practiceComplete, retryPractice, restorePractice, roundFinished, startPractice } from "./practice";
const questions = [
  { id: "a", q: "Capital of France?", a: "Paris", section_id: "one" },
  { id: "b", q: "Capital of Italy?", a: "Rome", section_id: "one" },
  { id: "c", q: "Capital of Spain?", a: "Madrid", section_id: "one" },
];
const items = questions.map(q => ({ ...q, choices: practiceChoices(q, questions) }));
describe("multiple-choice Practice", () => {
  it("writes only the reached question and reuses its choices on retries", async () => {
    const write = vi.fn(async (_question: { id: string }) => ["Lyon", "Nice", "Lille"]);
    let run = startPractice(questions.map(q => ({ ...q, choices: [] })));
    run = await preparePracticeQuestion(run, write, questions);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[0]).toMatchObject({ id: "a" });
    expect(run.items[1]?.choices).toEqual([]);
    expect(run.items[2]?.choices).toEqual([]);
    expect(await preparePracticeQuestion(run, write, questions)).toBe(run);
    run = advancePractice(answerPractice(run, "Lyon"));
    run = await preparePracticeQuestion(run, write, questions);
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1]?.[0]).toMatchObject({ id: "b" });
    expect(run.items[2]?.choices).toEqual([]);
    run = advancePractice(answerPractice(run, "Rome"));
    run = await preparePracticeQuestion(run, write, questions);
    run = advancePractice(answerPractice(run, "Madrid"));
    const retry = retryPractice(run);
    expect(await preparePracticeQuestion(retry, write, questions)).toBe(retry);
    expect(write).toHaveBeenCalledTimes(3);
  });
  it("does not write choices already saved on a question", async () => {
    const q = { ...questions[0]!, wrong_answers: ["Lyon", "Nice", "Lille"] };
    const run = startPractice([{ ...q, choices: practiceChoices(q, questions) }]);
    const write = vi.fn(async () => null);
    expect(await preparePracticeQuestion(run, write, questions)).toBe(run);
    expect(write).not.toHaveBeenCalled();
  });
  it("starts with exactly the selected questions", () => {
    const run = startPractice(items.slice(0, 2));
    expect(run.total).toBe(2);
    expect(run.items.map(q => q.id)).toEqual(["a", "b"]);
  });
  it("includes the correct answer once and distinct saved alternatives", () => {
    const q = questions[0]!;
    const choices = practiceChoices(q, [...questions, { ...q, id: "duplicate", a: " paris " }]);
    expect(choices).toHaveLength(3);
    expect(choices.filter(c => c === "Paris")).toHaveLength(1);
    expect(new Set(choices)).toEqual(new Set(["Paris", "Rome", "Madrid"]));
  });
  it("uses the saved wrong choices instead of other questions' answers", () => {
    const q = { ...questions[0]!, wrong_answers: ["Lyon", "Marseille", "Nice"] };
    expect(needsChoices(q)).toBe(false);
    expect(needsChoices(questions[0]!)).toBe(true);
    expect(new Set(practiceChoices(q, questions))).toEqual(new Set(["Paris", "Lyon", "Marseille", "Nice"]));
  });
  it("drops wrong choices that repeat the answer, each other, or dodge the question", () => {
    expect(cleanWrongAnswers("Paris", [" paris ", "Lyon", "lyon", "None of the above", "", "Nice", "Lille", "Metz"])).toEqual(["Lyon", "Nice", "Lille"]);
  });
  it("supports a study set with only one distinct answer", () => {
    expect(practiceChoices(questions[0]!, [questions[0]!])).toEqual(expect.arrayContaining(["Paris", "None of these answers."]));
  });
  it("checks the actual choice and locks an answer after checking", () => {
    const run = answerPractice(startPractice(items), "Rome");
    expect(run.results['a']).toBe(false);
    expect(answerPractice(run, "Paris")).toBe(run);
    expect(advancePractice(startPractice(items)).index).toBe(0);
  });
  it("retries only missed questions until all are correct, across repeated misses", () => {
    let run = startPractice(items);
    run = advancePractice(answerPractice(run, "Paris"));
    run = advancePractice(answerPractice(run, "Paris"));
    run = advancePractice(answerPractice(run, "Madrid"));
    expect(roundFinished(run)).toBe(true);
    expect(practiceComplete(run)).toBe(false);
    expect(run.firstScore).toBe(2);
    run = retryPractice(run);
    expect(run.items.map(q => q.id)).toEqual(["b"]);
    run = advancePractice(answerPractice(run, "Paris"));
    run = retryPractice(run);
    expect(run.round).toBe(3);
    expect(run.items.map(q => q.id)).toEqual(["b"]);
    run = advancePractice(answerPractice(run, "Rome"));
    expect(practiceComplete(run)).toBe(true);
    expect(run.mastered).toHaveLength(3);
    expect(run.firstScore).toBe(2);
    expect(retryPractice(run)).toBe(run);
  });
  it("cannot declare an empty or unfinished test complete", () => {
    expect(practiceComplete(startPractice([]))).toBe(false);
    const run = startPractice(items);
    expect(roundFinished(run)).toBe(false);
    expect(retryPractice(run)).toBe(run);
  });
  it("returns to the same question, answers and retry round after leaving", () => {
    let run = startPractice(items);
    run = advancePractice(answerPractice(run, "Paris"));
    const wrong = items[1]?.choices.find(c => c !== "Rome") ?? "";
    run = answerPractice(run, wrong);
    const back = restorePractice(JSON.parse(JSON.stringify({ run, summary: false })), questions);
    expect(back?.run.index).toBe(1);
    expect(back?.run.results).toEqual({ a: true, b: false });
    expect(back?.run.items.map(i => i.choices)).toEqual(run.items.map(i => i.choices));
    run = advancePractice(answerPractice(advancePractice(run), "Madrid"));
    const retry = retryPractice(run);
    const round2 = restorePractice(JSON.parse(JSON.stringify({ run: retry, summary: false })), questions);
    expect(round2?.run.round).toBe(2);
    expect(round2?.run.items.map(i => i.id)).toEqual(["b"]);
    expect(round2?.run.firstScore).toBe(2);
  });
  it("does not bring back a finished test, a missing question or nothing saved", () => {
    let run = startPractice(items.slice(0, 1));
    expect(restorePractice({ run, summary: false }, questions.slice(1))).toBeNull();
    run = advancePractice(answerPractice(run, "Paris"));
    expect(restorePractice({ run, summary: true }, questions)).toBeNull();
    expect(restorePractice(null, questions)).toBeNull();
  });
});