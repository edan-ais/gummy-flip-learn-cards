import { useAnswerSound } from "@/lib/sound-cues";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Undo2, Pencil, Eraser, BookA, Check, MoreHorizontal, Volume2, PartyPopper, Loader2, Pointer } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { DrawLayer, type Stroke } from "@/components/study/DrawLayer";
import { WordLab } from "@/components/study/WordLab";
import { BreakCard } from "@/components/study/BreakCard";
import { examQuery, logEvent, useGrade } from "@/lib/exam-data";
import { requeue, studyOrder, type Grade } from "@/lib/srs";
import { useSettings } from "@/lib/settings";
import { lessonPlan, pacedOrder } from "@/lib/pacing";
import { chapterGroups } from "@/lib/chapter-label";
import { chunks } from "@/lib/literacy";
import { load, save } from "@/lib/study";
import { SpokenWords } from "@/components/study/FlashcardAudio";
import { useFlashcardSpeech } from "@/lib/flashcard-speech";
import { useIsMobile } from "@/hooks/use-mobile";
import { useGems } from "@/lib/gems-client";
import { FUNDS_EVENT } from "@/components/study/BrainBucksDialog";
import { flashcardAudioAllowed } from "@/lib/study-feedback";

export const Route = createFileRoute("/_authenticated/exam/$examId/cards")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Flashcards · StudyLamb" },
      { name: "description", content: "Review your StudyLamb flashcards, one question at a time." },
      { property: "og:title", content: "Flashcards · StudyLamb" },
      { property: "og:description", content: "Review your StudyLamb flashcards, one question at a time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Cards,
});

function Cards() {
  const { examId } = Route.useParams();
  const mobile = useIsMobile();
  const { data } = useSuspenseQuery(examQuery(examId));
  const { s, set } = useSettings();
  const { balance } = useGems();
  const audioAvailable = flashcardAudioAllowed(balance);
  useEffect(() => {
    if (balance !== undefined && !audioAvailable && s.flashcardAudio) set({ flashcardAudio: false });
  }, [balance, audioAvailable, s.flashcardAudio]);
  const grade = useGrade(examId);
  const answerSound = useAnswerSound();
  const [section, setSection] = useState<string | null>(null);
  const initial = useMemo(
    () => {
      const chosen = chapterGroups(data.sections).find((g) => g.name === section)?.ids;
      const items = data.cards.filter((c) => !chosen || (c.section_id !== null && chosen.has(c.section_id)));
      return pacedOrder(items, data.states, s.spaced, lessonPlan(items, data.states, data.plan, s.dailyGoal, data.today).pace);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [section, s.spaced, data.cards, data.plan.kind, data.plan.due_date, s.dailyGoal],
  );
  const [queue, setQueue] = useState(initial);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [draw, setDraw] = useState(false);
  const [lab, setLab] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [chunkDone, setChunkDone] = useState(0);
  const [onBreak, setOnBreak] = useState(false);
  const [dir, setDir] = useState(0);
  const touch = useRef<number | null>(null);
  const questionRef = useRef<HTMLHeadingElement | null>(null);
  const [cardHeight, setCardHeight] = useState(300);

  useEffect(() => {
    answerSound.reset();
    setQueue(initial);
    setPos(0);
    setFlipped(false);
  }, [initial]);
  const c = queue[pos];
  const speech = useFlashcardSpeech(c ? (flipped ? c.a : c.q) : "", s.flashcardAudio && audioAvailable && !onBreak, s.speechRate, `${c?.id ?? "done"}:${pos}:${flipped}`);
  useEffect(() => {
    const question = questionRef.current;
    if (!question) return;
    const measure = () => setCardHeight(Math.max(300, question.scrollHeight + 180));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(question);
    return () => observer.disconnect();
  }, [c?.id, pos, onBreak]);
  useEffect(() => {
    if (c) setStrokes(load(c.id, []));
  }, [c?.id]);

  const go = (n: number) => {
    if (n < 0 || n >= queue.length) return;
    setDir(n > pos ? 1 : -1);
    setPos(n);
    setFlipped(false);
    setDraw(false);
    setLab(false);
  };
  const rate = (g: Grade) => {
    if (!c) return;
    answerSound.mark(g === "good" || g === "easy", s.flashcardAudio && audioAvailable);
    grade(c.id, "card", g);
    if (s.spaced) setQueue((q) => requeue(q, pos, g));
    const n = chunkDone + 1;
    setChunkDone(n);
    if (s.adhd && n % s.chunkSize === 0) setOnBreak(true);
    setDir(1);
    setPos((p) => p + 1);
    setFlipped(false);
    setDraw(false);
    setLab(false);
  };

  if (!data.cards.length) return <main className="fit-page"><p className="text-center text-muted-foreground">No cards yet.</p></main>;
  const doneAll = pos >= queue.length;
  const showing = !onBreak && !doneAll && !!c;
  const audioOn = s.flashcardAudio && audioAvailable;
  const tapAudio = () => {
    if (audioOn) return set({ flashcardAudio: false });
    if (!audioAvailable) return void window.dispatchEvent(new Event(FUNDS_EVENT));
    set({ flashcardAudio: true });
  };
  const count = `Card ${Math.min(pos + 1, queue.length)} of ${queue.length}`;

  return (
    <main className="fit-page cards-focus">
      <h1 className="sr-only">Flashcards</h1>
      {speech.dialog}
      {speech.error && <p role="status" className="text-sm text-muted-foreground">{speech.error}</p>}
      <div className="card-top-row">
        <button type="button" className="card-ctl card-undo" aria-label="Previous card" title="Previous card" disabled={!showing || pos === 0} onClick={() => go(pos - 1)}><Undo2 /></button>
      {s.adhd ? (
        <div className="chunk-dots" role="img" aria-label={`${chunkDone % s.chunkSize} of ${s.chunkSize} in this chunk`}>
          {Array.from({ length: s.chunkSize }, (_, i) => (
            <span key={i} data-on={i < chunkDone % s.chunkSize} />
          ))}
        </div>
      ) : (
        <div className="progress-track" role="img" aria-label={count}>
          <span style={{ width: `${(Math.min(pos + 1, queue.length) / queue.length) * 100}%` }} />
        </div>
      )}
      </div>

      <div className="card-area" data-deck={showing ? Math.min(2, queue.length - pos - 1) : undefined} style={{ minHeight: cardHeight }}>
        {onBreak ? (
          <BreakCard
            done={chunkDone}
            onPick={(v) => {
              logEvent(examId, "focus", v);
              setOnBreak(false);
            }}
            onContinue={() => setOnBreak(false)}
          />
        ) : doneAll || !c ? (
          <div className="gummy-card flex h-full flex-col items-center justify-center gap-3 text-center animate-pop">
            <PartyPopper size={48} className="text-primary" aria-hidden />
            <h2 className="font-display text-2xl font-bold">All caught up!</h2>
            <p className="text-sm text-muted-foreground">Cards you missed will come back sooner. Known ones come back for quick review later.</p>
            <button className="gummy-btn" data-variant="primary" onClick={() => (setQueue(studyOrder(queue, data.states, s.spaced)), setPos(0))}>
              Review again
            </button>
          </div>
        ) : (
          <div
            key={c.id + pos}
            className="flip-scene h-full"
            data-dir={dir}
              onTouchStart={(e) => (touch.current = !mobile || draw ? null : e.touches[0]?.clientX ?? null)}
            onTouchEnd={(e) => {
                if (!mobile || touch.current == null || s.spaced) return;
              const end = e.changedTouches[0];
              if (!end) return;
              const dx = end.clientX - touch.current;
              if (Math.abs(dx) > 60) go(pos + (dx < 0 ? 1 : -1));
              touch.current = null;
            }}
          >
            <div
              className="flip-card h-full"
              data-flipped={flipped}
              data-drawing={draw}
              role="button"
              tabIndex={0}
              aria-pressed={flipped}
              aria-label={flipped ? "Show question" : "Flip to show answer"}
              onClick={() => !draw && !lab && setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !draw) {
                  e.preventDefault();
                  setFlipped((f) => !f);
                }
              }}
            >
              <div className="card-face gummy-card" aria-hidden={flipped}>
                <h2 ref={questionRef} className="card-q card-scroll"><SpokenWords text={c.q} current={!flipped ? speech.word : -1} /></h2>
                <span className="card-foot">{draw ? <>Draw anywhere</> : <><Pointer size={18} aria-hidden /> Tap to flip</>}</span>
                {!flipped && <DrawLayer strokes={strokes} active={draw} onCommit={(x) => (setStrokes(x), save(c.id, x))} />}
              </div>
              <div className="card-face card-back gummy-card" aria-hidden={!flipped}>
                <div className="card-scroll">
                  <h2 className="mt-2 text-base font-extrabold leading-snug">{c.q}</h2>
                  {lab ? (
                    <>
                      <p className="mt-2 leading-relaxed"><SpokenWords text={c.a} current={flipped ? speech.word : -1} /></p>
                      <WordLab text={c.a} />
                    </>
                  ) : s.adhd && !s.flashcardAudio ? (
                    <ul className="answer-chunks">
                      {chunks(c.a).map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 leading-relaxed"><SpokenWords text={c.a} current={flipped ? speech.word : -1} /></p>
                  )}
                </div>
                <span className="card-foot">{draw ? <>Draw anywhere</> : <><Pointer size={18} aria-hidden /> Tap to flip</>}</span>
                {flipped && <DrawLayer strokes={strokes} active={draw} onCommit={(x) => (setStrokes(x), save(c.id, x))} />}
              </div>
            </div>
          </div>
        )}
        {showing && c && (
          <div className="card-controls">
            <button type="button" className="card-ctl" data-on={audioOn} aria-pressed={audioOn} aria-label={audioOn ? "Turn off flashcard audio" : "Turn on flashcard audio"} onClick={tapAudio}>
              {audioOn && speech.loading ? <Loader2 className="animate-spin" /> : <Volume2 />}
            </button>
            <button type="button" className="card-ctl" data-on={draw} aria-pressed={draw} aria-label={draw ? "Stop drawing" : "Draw on card"} onClick={() => setDraw(!draw)}>
              <Pencil />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="card-ctl" aria-label="Card options"><MoreHorizontal /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" collisionPadding={12} className="chapter-menu max-h-[70dvh] overflow-y-auto">
                {!s.spaced && <DropdownMenuItem disabled={pos === queue.length - 1} onSelect={() => go(pos + 1)}><ChevronRight size={14} className="mr-2" /> Next card</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => (setStrokes([]), save(c.id, []))}><Eraser size={14} className="mr-2" /> Clear drawing</DropdownMenuItem>
                {s.dyslexia && flipped && <DropdownMenuItem onSelect={() => setLab(!lab)}><BookA size={14} className="mr-2" /> Word lab</DropdownMenuItem>}
                {chapterGroups(data.sections).length > 1 && <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Chapter</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={section ?? "all"} onValueChange={(v) => setSection(v === "all" ? null : v)}>
                    <DropdownMenuRadioItem value="all">All chapters</DropdownMenuRadioItem>
                    {chapterGroups(data.sections).map((g) => (
                      <DropdownMenuRadioItem key={g.name} value={g.name}>{g.name}</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {showing && flipped && (
        <div className="grade-row animate-pop">
          <button className="gummy-btn" data-variant="again" onClick={() => rate("again")}>
            Again
          </button>
          <button className="gummy-btn" data-variant="soft" onClick={() => rate("good")}>
            <Check size={16} /> Got it
          </button>
          <button className="gummy-btn" data-variant="success" onClick={() => rate("easy")}>
            Easy
          </button>
        </div>
      )}
    </main>
  );
}
