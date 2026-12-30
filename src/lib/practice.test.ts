import { describe, expect, it } from "vitest";
import { cleanWrongAnswers, needsChoices, answerPractice, advancePractice, practiceChoices, practiceComplete, retryPractice, roundFinished, startPractice } from "./practice";
const questions = [
  { id: "a", q: "Capital of France?", a: "Paris", section_id: "one" },
  { id: "b", q: "Capital of Italy?", a: "Rome", section_id: "one" },
  { id: "c", q: "Capital of Spain?", a: "Madrid", section_id: "one" },
];
const items = questions.map(q => ({ ...q, choices: practiceChoices(q, questions) }));
describe("multiple-choice Practice", () => {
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
});