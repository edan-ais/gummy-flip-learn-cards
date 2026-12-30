import { useAnswerSound } from "@/lib/sound-cues";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ClipboardCheck, Loader2, RotateCcw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Page } from "@/components/study/Shell";
import { examQuery, practiceRunQuery, savePracticeRun, useGrade } from "@/lib/exam-data";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { pickExam } from "@/lib/srs";
import { ReadAloud } from "@/lib/read-aloud";
import { practiceChoicesFor } from "@/lib/study.functions";
import { choicesCost } from "@/lib/gems";
import { canAfford } from "@/lib/study-feedback";
import { actionError, useGems, useSpendGuard } from "@/lib/gems-client";
import { preparePracticeQuestion, needsChoices, answerPractice, advancePractice, missedPractice, practiceChoices, practiceComplete, restorePractice, retryPractice, roundFinished, startPractice, type PracticeRun } from "@/lib/practice";

export const Route = createFileRoute("/_authenticated/exam/$examId/practice")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Practice · StudyLamb" },
    { name: "description", content: "Choose your multiple-choice test length and retry missed questions until you get every answer." },
    { property: "og:title", content: "Practice · StudyLamb" },
    { property: "og:description", content: "Choose your multiple-choice test length and retry missed questions until you get every answer." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Practice,
});

function Practice() {
  const { examId } = Route.useParams();
  const { data } = useSuspenseQuery(examQuery(examId));
  const grade = useGrade(examId);
  const saveGrade = useMutation({
    mutationFn: ({ id, correct }: { id: string; correct: boolean }) => grade(id, "question", correct ? "good" : "again"),
    onError: () => toast.error("Your answer wasn't saved to study progress. Please check your connection."),
  });
  const answerSound = useAnswerSound();
  const qc = useQueryClient();
  const { balance, refresh } = useGems();
  const { confirmSpend, dialog } = useSpendGuard();
  const writeChoices = useMutation({ mutationFn: useServerFn(practiceChoicesFor) });
  const [count, setCount] = useState(5);
  const { data: saved } = useSuspenseQuery(practiceRunQuery(examId));
  const [resumed] = useState(() => restorePractice(saved, data.questions));
  const [run, setRunState] = useState<PracticeRun | null>(resumed?.run ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const [summary, setSummaryState] = useState(resumed?.summary ?? false);
  const [ending, setEnding] = useState(false);
  const pendingSave = useRef<{ state: unknown } | null>(null);
  const savingNow = useRef(false);
  const saveWarned = useRef(false);
  /** Only the newest step is sent, so a quick exit never waits behind older saves. */
  async function flushSave() {
    if (savingNow.current) return;
    savingNow.current = true;
    try {
      while (pendingSave.current) {
        const { state } = pendingSave.current;
        pendingSave.current = null;
        try { await savePracticeRun(examId, state); } catch {
          if (!saveWarned.current) {
            saveWarned.current = true;
            toast.error("Your place in this test wasn't saved. Please check your connection.");
          }
        }
      }
    } finally { savingNow.current = false; }
  }
  /** Every step is saved so leaving and coming back lands on the same question. */
  function commit(next: PracticeRun | null, showSummary = false) {
    setRunState(next);
    setSummaryState(showSummary);
    const state = next && !practiceComplete(next) ? { run: next, summary: showSummary } : null;
    qc.setQueryData(practiceRunQuery(examId).queryKey, state);
    pendingSave.current = { state };
    void flushSave();
  }
  const [preparing, setPreparing] = useState(false);
  const preparingRef = useRef(false);
  const pool = data.questions.filter(q => q.a.trim());
  // The built-in sample class keeps its questions in the app, so nothing is written or charged for it.
  const canWrite = !data.exam.is_sample;
  const perQuestionCost = choicesCost(1);

  async function showQuestion(next: PracticeRun) {
    if (preparingRef.current) return;
    preparingRef.current = true;
    setPreparing(true);
    commit(next);
    setSelected(null);
    try {
      const ready = await preparePracticeQuestion(next, async (question) => {
        const cost = perQuestionCost;
        if (balance != null && !canAfford(cost, balance)) {
          toast("Using simpler answer choices for now. Top up BrainBucks to get test-style choices.");
          return null;
        }
        if (!(await confirmSpend(cost))) return null;
        try {
          const { choices } = await writeChoices.mutateAsync({ data: { examId, ids: [question.id] } });
          void refresh();
          void qc.invalidateQueries({ queryKey: ["exam", examId] });
          return choices[question.id] ?? null;
        } catch (e) {
          actionError(e, "The answer choices couldn't be written. Using simpler choices for this question.");
          return null;
        }
      }, [...data.questions, ...data.cards]);
      if (ready !== next) commit(ready);
    } finally {
      preparingRef.current = false;
      setPreparing(false);
    }
  }

  function start() {
    const chosen = pickExam(pool, data.states, Math.min(count, pool.length));
    answerSound.reset();
    void showQuestion(startPractice(chosen.map(q => ({ ...q, choices: canWrite && needsChoices(q) ? [] : practiceChoices(q, [...data.questions, ...data.cards]) }))));
  }

  // A test left while its choices were still being written picks that question back up.
  useEffect(() => {
    const item = resumed?.run.items[resumed.run.index];
    if (resumed && !resumed.summary && item && !item.choices.length) void showQuestion(resumed.run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endTest = (
    <>
      <button type="button" className="caption mx-auto mt-5 block underline" onClick={() => setEnding(true)}>End this test</button>
      {ending && <DeleteDialog title="End this test?" description="Your place in this test will be cleared. Your study progress stays saved."
        onConfirm={async () => { commit(null); setSelected(null); }} onClose={() => setEnding(false)} />}
    </>
  );

  if (!run) return (
    <Page title="Practice" eyebrow="Pick a test. Build your confidence.">
      <div className="gummy-card space-y-5">
        <div className="flex items-center gap-3"><ClipboardCheck className="text-primary shrink-0" size={28} /><h2 className="text-xl font-bold">How many questions?</h2></div>
        <div className="pill-row" role="group" aria-label="Question count">
          {[5, 10, 20].map(n => <button key={n} className="pill" data-active={count === n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
          <button className="pill" data-active={count === Infinity} aria-pressed={count === Infinity} onClick={() => setCount(Infinity)}>All</button>
        </div>
        <p className="text-muted-foreground">Choose one answer per question. At the end, retry only the ones you missed until you get them all.</p>
        <p className="caption">{pool.length ? `${Math.min(count, pool.length)} questions · no timer` : "Add Q&A materials to get practice questions."}</p>
        {canWrite && pool.some(needsChoices) && <p className="caption">Professor Lamby writes choices for one question at a time, when you reach it: {perQuestionCost} {perQuestionCost === 1 ? "BrainBuck" : "BrainBucks"} per question needing new choices. Saved choices and retries are free.</p>}
        <button className="gummy-btn w-full" data-variant="primary" disabled={!pool.length || writeChoices.isPending} onClick={() => void start()}>
          {writeChoices.isPending ? <><Loader2 className="animate-spin" size={18} /> Writing answer choices…</> : <>Start test <ArrowRight size={18} /></>}
        </button>
      </div>
      {dialog}
    </Page>
  );

  if (summary) {
    const complete = practiceComplete(run);
    const missed = missedPractice(run);
    const right = Object.values(run.results).filter(Boolean).length;
    return (
      <Page title={complete ? "You got them all!" : "Keep building"} eyebrow={complete ? "Practice complete" : `Round ${run.round} complete`}>
        <div className="gummy-card space-y-4 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-muted text-primary" aria-hidden="true">{complete ? <Trophy size={42} /> : <RotateCcw size={36} />}</div>
          <h2 className="text-2xl font-extrabold">{run.mastered.length} of {run.total} answered correctly</h2>
          <p className="text-muted-foreground">{complete ? "You stuck with it and answered every question correctly." : `${right} of ${run.items.length} correct this round. Only the ${missed.length} you missed will return.`}</p>
          <p className="caption">First try: {run.firstScore ?? right} of {run.total}</p>
          {complete ? (
            <button className="gummy-btn w-full" data-variant="success" onClick={() => commit(null)}>Choose another test <Check size={18} /></button>
          ) : (
            <button className="gummy-btn w-full" data-variant="primary" onClick={() => { answerSound.reset(); setSelected(null); void showQuestion(retryPractice(run)); }}>Retry {missed.length} missed {missed.length === 1 ? "question" : "questions"} <RotateCcw size={18} /></button>
          )}
        </div>
        {!complete && endTest}
      </Page>
    );
  }

  const item = run.items[run.index];
  if (!item) return null;
  const checked = run.results[item.id] !== undefined;
  const correct = run.results[item.id] === true;
  const answered = Object.keys(run.results).length;
  return (
    <Page title="Practice" eyebrow={run.round > 1 ? `Retry round ${run.round - 1} · missed questions only` : "Choose the best answer"}>
      <div className="mb-5 space-y-2">
        <div className="flex justify-between gap-3 text-sm font-bold"><span>Question {run.index + 1} of {run.items.length}</span><span className="text-muted-foreground">{run.mastered.length} of {run.total} correct</span></div>
        <div className="progress-track" role="progressbar" aria-label="Round progress" aria-valuemin={0} aria-valuemax={run.items.length} aria-valuenow={answered}><span style={{ width: `${100 * answered / run.items.length}%` }} /></div>
      </div>
      <div className="gummy-card space-y-5" key={`${run.round}-${item.id}`}>
        <div className="flex items-start gap-3"><h2 className="min-w-0 flex-1 text-xl font-bold leading-relaxed" id="practice-question">{item.q}</h2><ReadAloud text={item.q} /></div>
        {preparing ? <div role="status" className="flex items-center gap-3 text-muted-foreground"><Loader2 className="animate-spin shrink-0" size={20} />Writing choices for this question…</div> : <fieldset className="space-y-3 min-w-0" aria-labelledby="practice-question">
          <legend className="sr-only">Answer choices</legend>
          {item.choices.map((choice, i) => {
            const isAnswer = checked && choice === item.a.trim();
            return <label key={choice} className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-base leading-relaxed transition-colors ${isAnswer ? "border-success bg-[var(--success-tint)]" : selected === choice ? "border-primary bg-muted" : "border-border bg-card"}`}>
              <input type="radio" name="practice-answer" value={choice} aria-label={choice} checked={selected === choice} disabled={checked} onChange={() => setSelected(choice)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
              <span className="min-w-0 flex-1 break-words"><span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + i)}.</span>{choice}</span>
              {isAnswer && <Check className="mt-1 shrink-0 text-success" size={20} aria-label="Correct answer" />}
            </label>;
          })}
        </fieldset>}
        {checked && <div role="status" className="rounded-2xl bg-muted p-4" data-tone={correct ? "ok" : undefined}>
          <p className="font-bold">{correct ? "That's it!" : "Not yet — this one will come back."}</p>
          {!correct && <p className="mt-2 leading-relaxed">The answer: {item.a}</p>}
        </div>}
        <button className="gummy-btn w-full" data-variant={checked && correct ? "success" : "primary"} disabled={preparing || (!checked && selected === null)} onClick={() => {
          if (!checked && selected !== null) {
            const next = answerPractice(run, selected);
            if (next === run) return;
            commit(next);
            const ok = next.results[item.id] === true;
            answerSound.mark(ok);
            saveGrade.mutate({ id: item.id, correct: ok });
          } else if (checked) {
            const next = advancePractice(run);
            if (roundFinished(next) && next.index === next.items.length - 1) {
              commit(next, true);
              setSelected(null);
            } else void showQuestion(next);
          }
        }}>{!checked ? "Check answer" : run.index === run.items.length - 1 ? "See results" : "Next question"}{checked && <ArrowRight size={18} />}</button>
      </div>
      {endTest}
      {dialog}
    </Page>
  );
}
