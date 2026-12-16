import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, Shuffle, MoreHorizontal, Loader2, Sparkles, MessagesSquare, Wand2, X, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaskProgress } from "@/components/study/TaskProgress";
import { EPISODE_SECONDS } from "@/lib/progress-estimate";
import { toast } from "sonner";
import { actionError, useSpendGuard } from "@/lib/gems-client";
import { GEM_COST } from "@/lib/gems";
import { examQuery } from "@/lib/exam-data";
import { usePlayer, fmt, type Track } from "@/lib/player";
import { episodeAudio, speak } from "@/lib/study.functions";
import { studyOrder, weakness, mastery } from "@/lib/srs";
import { useSettings } from "@/lib/settings";
import { isScript } from "@/lib/scripts";
import { ClassArtwork } from "@/components/study/ClassArtwork";
import { SpokenWords } from "@/components/study/FlashcardAudio";
import { playbackWord } from "@/lib/flashcard-speech";
import { clipTexts } from "@/lib/chunk-text";

export const Route = createFileRoute("/_authenticated/exam/$examId/podcast")({
  head: () => ({
    meta: [
      { title: "Listen · StudyLamb" },
      { name: "description", content: "Listen to your StudyLamb Q&A and Abstract study episodes." },
      { property: "og:title", content: "Listen · StudyLamb" },
      { property: "og:description", content: "Listen to your StudyLamb Q&A and Abstract study episodes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Podcast,
});

function Podcast() {
  const { examId } = Route.useParams();
  const { data } = useSuspenseQuery(examQuery(examId));
  const { s } = useSettings();
  const qc = useQueryClient();
  const p = usePlayer();
  const ep = useServerFn(episodeAudio);
  const say = useServerFn(speak);
  const [mode, setMode] = useState<"qa" | "abstract">("abstract");
  const [making, setMaking] = useState<string | null>(null);
  const [makingSince, setMakingSince] = useState(0);
  const spend = useSpendGuard();
  const script = isScript(data.materials);

  const qa = useMemo(() => {
    const ordered = script ? [...data.cards].sort((a, b) => a.position - b.position) : s.spaced
      ? [...data.cards].sort((a, b) => weakness(data.states.get(b.id)) - weakness(data.states.get(a.id)))
      : studyOrder(data.cards, data.states, false);
    return ordered;
  }, [data, s.spaced, script]);

  const qaTracks: Track[] = qa.map((c) => ({
    key: `${script ? "script" : "qa"}:${c.id}`,
    title: c.q,
    subtitle: script ? "Exact script" : "Q&A",
    resolve: async () => {
      const text = script ? c.a : `Question. ${c.q} ... Think about it. ... Answer. ${c.a}`;
      try {
        const quote = await say({ data: { text, quoteOnly: true } });
        if (!(await spend.confirmSpend(quote.cost))) throw new Error("Audio creation paused.");
        return (await say({ data: { text } })).urls;
      } catch (e) { actionError(e, "Could not make this audio."); throw e; }
      finally { qc.invalidateQueries({ queryKey: ["gems"] }); }
    },
  }));
  const absTracks: Track[] = data.podcasts.map((x) => ({
    key: `ep:${x.id}`,
    title: x.title,
    subtitle: x.detail || "Episode",
    resolve: async () => {
      if (!x.audio_urls.length && !x.storage_paths.length && x.status !== "generating" && !(await spend.confirmSpend(GEM_COST.episode))) throw new Error("Episode creation paused.");
      if (x.status !== "ready") { setMaking(x.id); setMakingSince(Date.now()); }
      try {
        const r = await ep({ data: { podcastId: x.id } });
        if (x.status !== "ready") qc.invalidateQueries({ queryKey: ["exam", examId] });
        qc.invalidateQueries({ queryKey: ["gems"] });
        return r.urls;
      } catch (e) {
        actionError(e, "Could not make this episode.");
        throw e;
      } finally {
        setMaking(null);
      }
    },
  }));

  const tracks = script || mode === "qa" ? qaTracks : absTracks;
  const [words, setWords] = useState(false);
  const wordsRef = useRef<HTMLDivElement>(null);
  // What Professor Lamby is saying in the clip that is playing now.
  const spoken = useMemo(() => {
    const key = p.current?.key ?? "";
    const id = key.slice(key.indexOf(":") + 1);
    if (key.startsWith("ep:")) return clipTexts(data.podcasts.find((x) => x.id === id)?.script ?? "", 900, p.parts)[p.part] ?? "";
    const c = data.cards.find((x) => x.id === id);
    if (!c) return "";
    return clipTexts(key.startsWith("script:") ? c.a : `Question. ${c.q} ... Think about it. ... Answer. ${c.a}`, 1200, p.parts)[p.part] ?? "";
  }, [p.current?.key, p.part, p.parts, data.podcasts, data.cards]);
  const word = words && spoken ? playbackWord(spoken, p.time, p.duration) : -1;
  useEffect(() => {
    const box = wordsRef.current;
    const el = box?.querySelector<HTMLElement>(".spoken-word[data-current='true']");
    if (box && el) box.scrollTo({ top: el.offsetTop - box.clientHeight / 2, behavior: "smooth" });
  }, [word]);
  const currentKey = p.current?.key;
  const inThis = currentKey && tracks.some((t) => t.key === currentKey);
  const playAll = () => (inThis ? p.toggle() : p.playQueue(tracks, 0));

  return (
    <main className="pod-page">
      {spend.dialog}
      <div className="pod-hero">
        <div className="pod-cover" data-mode={script ? "qa" : mode}>
          <ClassArtwork title={data.exam.course?.title ?? data.exam.title} sample={data.exam.is_sample} />
        </div>
      </div>
      <div className="px-4">
        {!script && <div className="seg mt-1" role="tablist">
          <button role="tab" aria-selected={mode === "abstract"} data-active={mode === "abstract"} onClick={() => setMode("abstract")}>
            <Wand2 size={15} /> Abstract
          </button>
          <button role="tab" aria-selected={mode === "qa"} data-active={mode === "qa"} onClick={() => setMode("qa")}>
            <MessagesSquare size={15} /> Q&A
          </button>
        </div>}
        <h1 className="pod-title mt-4">{script ? "Your exact script" : mode === "qa" ? "Every question, answered" : "Make it memorable"}</h1>
        <p className="pod-desc">
          {script ? "Every word, in the original order." : mode === "qa"
            ? s.spaced
              ? "All questions and answers, the ones you're struggling with first."
              : "All questions and answers, in order."
            : "Each section told as a story with analogies, mnemonics and recall breaks."}
        </p>
        <p className="pod-meta mt-1">
          {data.exam.course?.title} · {tracks.length} {script ? "passages" : mode === "qa" ? "questions" : "episodes"}
        </p>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-5 text-muted-foreground">
            <MoreHorizontal size={24} />
          </div>
          <div className="flex items-center gap-5">
            {!script && <button aria-label="Shuffle" className="text-muted-foreground" onClick={() => p.playQueue([...tracks].sort(() => Math.random() - 0.5), 0)}>
              <Shuffle size={24} />
            </button>}
            <button className="pod-play" onClick={playAll} aria-label={inThis && p.playing ? "Pause" : "Play all"} disabled={!tracks.length}>
              {inThis && p.loading ? <Loader2 className="animate-spin" /> : inThis && p.playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-0.5" />}
            </button>
          </div>
        </div>

        <ul className="mt-3">
          {tracks.map((t, i) => {
            const active = p.current?.key === t.key;
            const pod = !script && mode === "abstract" ? data.podcasts[i] : undefined;
            const card = script || mode === "qa" ? qa[i] : undefined;
            const m = card ? mastery(data.states.get(card.id)) : null;
            return (
              <li key={t.key}>
                <Button variant="ghost" className={`pod-row ${script ? "h-auto" : ""}`} disabled={!!making || p.loading || pod?.status === "generating"} onClick={() => (active ? p.toggle() : p.playQueue(tracks, i))}>
                  <span className="pod-thumb" data-mode={script ? "qa" : mode}>
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 text-left">
                    <p className="pod-row-title truncate" data-active={active}>
                      {active && p.playing && <Eq />}
                      {t.title}
                    </p>
                    {script && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{qa[i]?.a}</p>}
                    {pod && making === pod.id ? (
                      <div className="mt-1"><TaskProgress compact label="Creating your episode" startedAt={makingSince} estSeconds={EPISODE_SECONDS} cost={GEM_COST.episode} /></div>
                    ) : <p className="pod-meta truncate">
                      {pod
                        ? pod.status === "ready"
                          ? t.subtitle
                          : making === pod.id
                            ? "Creating your episode… about a minute"
                            : data.exam.is_sample ? t.subtitle : "Tap to create this episode"
                        : m === "known"
                          ? "Known · review"
                          : m === "learning"
                            ? "Still learning"
                            : "New"}
                    </p>}
                  </div>
                  <MoreHorizontal size={20} className="text-muted-foreground" />
                </Button>
              </li>
            );
          })}
        </ul>
        {p.error && inThis && <p className="mt-3 text-sm text-destructive" role="status">{p.error}</p>}
      </div>

      {inThis && p.current && (
        <div className="pod-now" data-open={words}>
          <button type="button" className="pod-expand" aria-expanded={words} aria-controls="pod-words" onClick={() => setWords(!words)}>
            {words ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
            {words ? "Hide words" : "Read along"}
          </button>
          {words && (
            <div id="pod-words" ref={wordsRef} className="pod-words" aria-live="off">
              {spoken ? <SpokenWords text={spoken} current={word} /> : <span className="text-muted-foreground">{p.loading ? "Getting the words ready…" : "The words show up here once this one starts playing."}</span>}
            </div>
          )}
          <div className="flex items-center gap-3">
            <span className="pod-thumb sm" data-mode={mode}>
              {script || mode === "qa" ? <MessagesSquare size={16} /> : <Sparkles size={16} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{p.current.title}</p>
              <p className="truncate text-xs text-muted-foreground">{p.current.subtitle}</p>
            </div>
            <button onClick={() => p.jump(-1)} aria-label="Previous">
              <SkipBack size={20} fill="currentColor" />
            </button>
            <button onClick={p.toggle} aria-label={p.playing ? "Pause" : "Play"}>
              {p.loading ? <Loader2 className="animate-spin" /> : p.playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
            </button>
            <button onClick={() => p.jump(1)} aria-label="Next">
              <SkipForward size={20} fill="currentColor" />
            </button>
            <Button variant="ghost" size="icon" className="shrink-0" onClick={p.close} aria-label="Close podcast player" title="Close podcast player"><X /></Button>
          </div>
          <input
            type="range"
            className="pod-seek"
            min={0}
            max={p.duration || 0}
            step={1}
            value={p.time}
            onChange={(e) => p.seek(Number(e.target.value))}
            aria-label="Seek"
            style={{ ["--pct" as string]: `${(p.time / (p.duration || 1)) * 100}%` }}
          />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{fmt(p.time)}</span>
            <span className="flex gap-3">
              <button onClick={() => p.skip(-15)}>-15s</button>
              <span>{s.speechRate}×</span>
              <button onClick={() => p.skip(15)}>+15s</button>
            </span>
            <span>{fmt(p.duration)}</span>
          </div>
        </div>
      )}
    </main>
  );
}

function Eq() {
  return (
    <span className="pod-eq" aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}
