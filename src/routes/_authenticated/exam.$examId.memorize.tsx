import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, RotateCcw, Pencil, Eraser, Undo2, MoreHorizontal, Volume2, Loader2, Pointer, Delete, Sparkles } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { DrawLayer, type Stroke } from "@/components/study/DrawLayer";
import { examQuery, useGrade } from "@/lib/exam-data";
import { useSettings } from "@/lib/settings";
import { lessonPlan, pacedOrder } from "@/lib/pacing";
import { chunks, syllables } from "@/lib/literacy";
import { MEMORY_ROUNDS, load, save, memoryScore, memoryWords, nearbyKey, passes } from "@/lib/study";
import { isScript, scriptRecallInput } from "@/lib/scripts";
import { useTypedSpeech } from "@/lib/flashcard-speech";
import { useGems } from "@/lib/gems-client";
import { FUNDS_EVENT } from "@/components/study/BrainBucksDialog";
import { flashcardAudioAllowed } from "@/lib/study-feedback";

export const Route = createFileRoute("/_authenticated/exam/$examId/memorize")({
  head: () => ({
    meta: [
      { title: "Memorize · StudyLamb" },
      { name: "description", content: "Practice recalling your StudyLamb answers with memory drills." },
      { property: "og:title", content: "Memorize · StudyLamb" },
      { property: "og:description", content: "Practice recalling your StudyLamb answers with memory drills." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Memorize,
});

const WORD_RE = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*[^A-Za-z0-9\s]*/g;
const SCRIPT_WORD_RE = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

/** Phones and tablets get the in-app keyboard; a computer types on its own keys. */
function useTouchKeys() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(pointer: coarse)");
    const on = () => setTouch(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return touch;
}

function Memorize() {
  const { examId } = Route.useParams();
  const { data } = useSuspenseQuery(examQuery(examId));
  const strict = isScript(data.materials);
  const { s, set } = useSettings();
  const { balance } = useGems();
  const audioAvailable = flashcardAudioAllowed(balance);
  const audioOn = s.flashcardAudio && audioAvailable;
  const grade = useGrade(examId);
  const touchKeys = useTouchKeys();
  const [section, setSection] = useState<string | null>(null);
  const order = useMemo(
    () => {
      const items = data.cards.filter((c) => !section || c.section_id === section);
      return pacedOrder(items, data.states, s.spaced, lessonPlan(items, data.states, data.plan, s.dailyGoal, data.today).pace);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [section, s.spaced, data.plan.kind, data.plan.due_date, s.dailyGoal],
  );
  const [pos, setPos] = useState(0);
  const [part, setPart] = useState(0);
  const [stage, setStage] = useState(0);
  const [complete, setComplete] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState("");
  const [draw, setDraw] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [dir, setDir] = useState(0);
  const c = order[pos];
  const parts = c ? (s.adhd ? chunks(c.a, 18) : [c.a]) : [];
  const text = parts[part] ?? "";
  const pieces = strict ? text.split(/([\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*)/gu) : null;
  const words = pieces ? pieces.filter((_, i) => i % 2 === 1) : text.match(WORD_RE) || [];
  // Where each word starts in the text, so the narrator can say exactly the word that was just typed.
  const offsets = useMemo(() => Array.from(text.matchAll(strict ? SCRIPT_WORD_RE : WORD_RE), (m) => m.index ?? 0), [text, strict]);
  const total = memoryWords(text).length;
  const recall = strict ? scriptRecallInput(text, value) : null;
  const entered = recall?.entered ?? (value.toLowerCase().match(/[a-z0-9]/g) || []);
  const currentIndex = recall?.current ?? entered.length;
  const firsts = memoryWords(text).map((w) => (w[0] ?? "").toLowerCase());
  const needsDigits = (strict ? words : memoryWords(text)).some((w) => /^\d/.test(w));
  const missAt = (i: number) => recall ? recall.misses[i] : entered[i] !== undefined && !nearbyKey(firsts[i] ?? "", entered[i] ?? "");
  const [slip, setSlip] = useState<{ typed: string; word: string; n: number } | null>(null);
  const speech = useTypedSpeech(text, audioOn && !!c, s.speechRate);

  useEffect(() => {
    if (balance !== undefined && !audioAvailable && s.flashcardAudio) set({ flashcardAudio: false });
  }, [balance, audioAvailable, s.flashcardAudio]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (c) setStrokes(load(c.id, []));
  }, [c?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => reset(0), [order]); // eslint-disable-line react-hooks/exhaustive-deps

  function reset(n: number) {
    setDir(n >= pos ? 1 : -1);
    setPos(n);
    setPart(0);
    setStage(0);
    setComplete(false);
    setFlipped(false);
    setValue("");
    setFeedback("");
    setSlip(null);
    setDraw(false);
  }
  const restart = (note = "") => {
    setStage(0);
    setPart(0);
    setComplete(false);
    setFlipped(false);
    setValue("");
    setSlip(null);
    setFeedback(note);
  };

  const check = (typed: string) => {
    if (!c) return;
    const exact = strict ? scriptRecallInput(text, typed) : null;
    const sc = exact ? { correct: exact.correct, total: exact.words.length, percent: exact.complete ? 100 : 0 } : memoryScore(text, typed);
    let fb = `${sc.correct} of ${sc.total} words matched. `;
    if (passes(sc.percent)) {
      if (stage < 2) {
        fb += `Your recall worked. Next: ${(MEMORY_ROUNDS[stage + 1] ?? "Next round").toLowerCase()}.`;
        setStage(stage + 1);
      } else if (part < parts.length - 1) {
        fb += "That chunk stuck. Next: the following piece.";
        setPart(part + 1);
        setStage(0);
      } else {
        setComplete(true);
        setFlipped(true);
        fb = "You recalled it with no words showing.";
        grade(c.id, "memorize", "good");
      }
    } else {
      if (stage > 0) grade(c.id, "memorize", "again");
      setStage(0);
      fb += "Not yet. Read the red words once, then type it again with all words showing.";
    }
    setValue("");
    setSlip(null);
    setFeedback(fb);
  };

  /** One key press, from the in-app keyboard or a computer keyboard. */
  const press = (v: string) => {
    if (!c || complete || flipped || draw) return;
    const exact = strict ? scriptRecallInput(text, v) : null;
    const next = exact?.entered ?? (v.toLowerCase().match(/[a-z0-9]/g) || []);
    const grew = next.length > entered.length;
    const i = exact ? exact.misses.findIndex(Boolean) : next.length - 1;
    const missed = exact ? i >= 0 : grew && i >= 0 && i < firsts.length && !nearbyKey(firsts[i] ?? "", next[i] ?? "");
    if (missed) {
      setSlip({ typed: exact?.entered[i] ?? next[i] ?? "", word: exact?.words[i] ?? memoryWords(text)[i] ?? "", n: Date.now() });
      navigator.vibrate?.(40);
    } else setSlip(null);
    // The narrator says each word as its letter is typed, never ahead of the student.
    if (grew) speech.say(offsets[next.length - 1]);
    setValue(v);
    setFeedback("");
    if (exact ? exact.finished : next.length >= total) check(v);
  };
  const pressRef = useRef({ press, value });
  pressRef.current = { press, value };

  // A computer keyboard types straight onto the card: no text box to tap first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return;
      const { press: go, value: v } = pressRef.current;
      if (e.key === "Backspace") { e.preventDefault(); go(v.slice(0, -1)); }
      else if (e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key)) { e.preventDefault(); go(v + e.key); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!c) return <main className="page"><p className="text-muted-foreground">No cards in this section.</p></main>;
  const currentWord = words[currentIndex]?.replace(/[^A-Za-z']/g, "");
  const showCurrent = s.dyslexia && !flipped && currentWord && !(stage === 2 || (stage === 1 && currentIndex % 2 === 1));
  const flip = () => {
    if (draw) return;
    // Peeking at the answer in a hidden-words round sends that round back to the start.
    if (!flipped && !complete && stage > 0) { setStage(0); setValue(""); setSlip(null); setFeedback("You took a look. Start again with all words showing."); }
    setFlipped((f) => !f);
  };
  const tapAudio = () => {
    if (audioOn) return set({ flashcardAudio: false });
    if (!audioAvailable) return void window.dispatchEvent(new Event(FUNDS_EVENT));
    set({ flashcardAudio: true });
  };
  const last = pos === order.length - 1;
  const foot = <span className="card-foot">{draw ? <>Draw anywhere</> : <><Pointer size={18} aria-hidden /> Tap to flip</>}</span>;

  return (
    <main className="fit-page cards-focus memo-focus">
      <h1 className="sr-only">Memorize</h1>
      {speech.dialog}
      <div className="flex gap-1.5" role="img" aria-label={`Round ${stage + 1} of 3: ${MEMORY_ROUNDS[stage]}`}>
        {MEMORY_ROUNDS.map((r, i) => (
          <div key={r} className="round-dot" data-on={i <= stage || complete} />
        ))}
      </div>
      {slip ? (
        <div className="slip-row memo-status" key={slip.n} role="status" aria-live="assertive">
          <span className="slip-key" aria-label={`You typed ${slip.typed}`}>{slip.typed.toUpperCase()}</span>
          <span>Not yet. That word is <b className="slip-word">{slip.word}</b>. Keep going.</span>
        </div>
      ) : feedback ? (
        <p className="memo-status memo-note animate-pop" role="status">{complete && <Sparkles size={16} aria-hidden />} {feedback}</p>
      ) : (
        <p className="memo-status text-sm font-bold text-primary">
          {MEMORY_ROUNDS[stage]}
          {parts.length > 1 && ` · Chunk ${part + 1}/${parts.length}`}
        </p>
      )}

      <div className="card-area" data-deck={Math.min(2, order.length - pos - 1)}>
        <div key={c.id + part} className="flip-scene h-full" data-dir={dir}>
          <div
            className="flip-card h-full"
            data-flipped={flipped}
            data-drawing={draw}
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label={flipped ? "Back to typing" : "Flip to see every word. Type the first letter of each word to recall it."}
            onClick={flip}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !draw) { e.preventDefault(); flip(); }
            }}
          >
            <div className="card-face gummy-card" aria-hidden={flipped}>
              <div className="card-scroll">
                {!strict && <h2 className="memo-q">{c.q}</h2>}
                <p className={strict ? "memory-text whitespace-pre-wrap" : "memory-text"}>
                  {(pieces ?? words).map((w, key) => {
                    if (pieces && key % 2 === 0) return w;
                    const i = pieces ? Math.floor(key / 2) : key;
                    const masked = stage === 2 || (stage === 1 && i % 2 === 1);
                    const done = recall ? Boolean(recall.matches[i] || recall.misses[i]) : i < entered.length;
                    const miss = done && missAt(i);
                    return (
                      <span key={i} className="memory-word" data-masked={masked} data-done={done} data-miss={miss} data-current={!complete && i === currentIndex}>
                        <span className="memory-ghost">{w}</span>
                        {done && <span className="memory-letter">{w}</span>}
                      </span>
                    );
                  })}
                </p>
              </div>
              {foot}
              {!flipped && <DrawLayer strokes={strokes} active={draw} onCommit={(x) => (setStrokes(x), save(c.id, x))} />}
            </div>
            <div className="card-face card-back gummy-card" aria-hidden={!flipped}>
              <div className="card-scroll">
                {!strict && <h2 className="memo-q">{c.q}</h2>}
                <p className={strict ? "memo-answer whitespace-pre-wrap" : "memo-answer"}>{text}</p>
              </div>
              {foot}
              {flipped && <DrawLayer strokes={strokes} active={draw} onCommit={(x) => (setStrokes(x), save(c.id, x))} />}
            </div>
          </div>
        </div>
        {pos > 0 && (
          <button type="button" className="card-ctl card-undo" aria-label="Previous card" title="Previous card" onClick={() => reset(pos - 1)}><Undo2 /></button>
        )}
        <div className="card-controls">
          <button type="button" className="card-ctl" data-on={audioOn} aria-pressed={audioOn} aria-label={audioOn ? "Turn off reading as you type" : "Read each word as you type"} onClick={tapAudio}>
            {audioOn && speech.loading ? <Loader2 className="animate-spin" /> : <Volume2 />}
          </button>
          <button type="button" className="card-ctl" data-on={draw} aria-pressed={draw} aria-label={draw ? "Stop drawing" : "Draw on card"} onClick={() => setDraw(!draw)}>
            <Pencil />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="card-ctl" aria-label="Card options"><MoreHorizontal /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="max-h-[70dvh] overflow-y-auto">
              <DropdownMenuItem disabled={last} onSelect={() => reset(pos + 1)}><ChevronRight size={14} className="mr-2" /> Next card</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => restart("Restarted with all words visible.")}><RotateCcw size={14} className="mr-2" /> Restart recall</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => (setStrokes([]), save(c.id, []))}><Eraser size={14} className="mr-2" /> Clear drawing</DropdownMenuItem>
              {data.sections.length > 1 && <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Chapter</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={section ?? "all"} onValueChange={(v) => setSection(v === "all" ? null : v)}>
                  <DropdownMenuRadioItem value="all">All chapters</DropdownMenuRadioItem>
                  {data.sections.map((x) => (
                    <DropdownMenuRadioItem key={x.id} value={x.id}>{(x.title.split("·")[0] ?? x.title).trim()}</DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {showCurrent && (
        <div className="flex items-center gap-2 text-sm" aria-live="polite">
          <span className="font-bold text-muted-foreground">Next word:</span>
          {syllables(currentWord ?? "").map((p, k) => (
            <span key={k} className="syl" data-alt={k % 2 === 1}>
              {k === 0 ? <><mark>{p[0]}</mark>{p.slice(1)}</> : p}
            </span>
          ))}
        </div>
      )}
      {flipped ? (
        <div className="memo-next animate-pop">
          <button className="gummy-btn" data-variant="soft" onClick={() => restart()}>
            <RotateCcw size={16} /> Again
          </button>
          <button className="gummy-btn" data-variant="primary" onClick={() => reset(last ? 0 : pos + 1)}>
            {last ? "Back to the first card" : "Next card"} <ChevronRight size={18} />
          </button>
        </div>
      ) : touchKeys && !draw ? (
        <div className="memo-keys" role="group" aria-label="Keyboard">
          {(needsDigits ? ["1234567890", ...KEY_ROWS] : KEY_ROWS).map((row, r, all) => (
            <div key={row} className="memo-key-row">
              {row.split("").map((k) => (
                <button key={k} type="button" className="memo-key" onPointerDown={(e) => { e.preventDefault(); press(value + k); }} onClick={(e) => { if (e.detail === 0) press(value + k); }}>{k}</button>
              ))}
              {r === all.length - 1 && (
                <button type="button" className="memo-key" data-wide="true" aria-label="Delete last letter" onPointerDown={(e) => { e.preventDefault(); press(value.slice(0, -1)); }} onClick={(e) => { if (e.detail === 0) press(value.slice(0, -1)); }}><Delete size={20} /></button>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </main>
  );
}
