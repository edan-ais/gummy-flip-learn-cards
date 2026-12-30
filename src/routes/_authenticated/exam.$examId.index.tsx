import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ClipboardCheck, RefreshCw, Target, AlertCircle, Pencil, ChevronDown, ChevronRight, MoreHorizontal, NotebookText } from "lucide-react";
import { toast } from "sonner";
import { BuildProgress, type BuildStage } from "@/components/study/BuildProgress";
import { actionError, useSpendGuard } from "@/lib/gems-client";
import { buildQuery, examQuery, useLessonPlan } from "@/lib/exam-data";
import { useSettings } from "@/lib/settings";
import { processExam, quoteStudyBuild } from "@/lib/study.functions";
import { LowBalanceNudge } from "@/lib/gems-client";
import { type PlanKind } from "@/lib/pacing";
import { refreshPlanReminders } from "@/lib/smart-reminders";
import { NotesPanel } from "@/components/study/NotesPanel";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays } from "lucide-react";
import { isScript, SCRIPT_MIME } from "@/lib/scripts";
import { ScriptEditor } from "@/components/study/ScriptEditor";
import { Button } from "@/components/ui/button";
import { ClassManager } from "@/components/study/ClassManager";
import { NumberTicker } from "@/components/study/NumberTicker";
import { ClassArtwork } from "@/components/study/ClassArtwork";
import { DateField } from "@/components/study/DateField";

export const Route = createFileRoute("/_authenticated/exam/$examId/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Exam overview · StudyLamb" },
      { name: "description", content: "Plan your exam prep and open your StudyLamb study materials." },
      { property: "og:title", content: "Exam overview · StudyLamb" },
      { property: "og:description", content: "Plan your exam prep and open your StudyLamb study materials." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExamHome,
});

function ExamHome() {
  const { examId } = Route.useParams();
  const { data } = useSuspenseQuery(examQuery(examId));
  const { s, set } = useSettings();
  const qc = useQueryClient();
  const router = useRouter();
  const retryFn = useServerFn(processExam);
  const quoteFn = useServerFn(quoteStudyBuild);
  const { mutateAsync: retry } = useMutation({ mutationFn: retryFn });
  const { mutateAsync: quote } = useMutation({ mutationFn: quoteFn });
  const spend = useSpendGuard();
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<null | "plan" | "notes" | "more">(null);
  // One lesson plan decides every number here: due date, kind of work and the daily card count all feed it.
  const lp = useLessonPlan(data, data.cards);
  const { due, known, total, today: todo } = lp;
  const newCount = lp.fresh;
  const own = !data.exam.is_sample;

  const { data: build } = useQuery({ ...buildQuery(examId), enabled: own });
  const running = build?.status === "running" ? build : null;
  // When the server finishes (or gives up), pull the new cards or the reason onto this screen.
  const wasRunning = useRef(false);
  useEffect(() => {
    const stale = data.exam.status === "processing" && build && build.status !== "running";
    if (build?.status === "running") wasRunning.current = true;
    else if (build && (wasRunning.current || stale)) {
      if (wasRunning.current && build.status === "completed") toast.success("Your study set is ready. Next: start with Cards.");
      if (wasRunning.current && build.status === "failed" && data.cards.length > 0) toast.error("Lamby couldn't add those pages. Your BrainBucks were returned.");
      wasRunning.current = false;
      void qc.invalidateQueries({ queryKey: ["exam", examId] });
      void qc.invalidateQueries({ queryKey: ["courses"] });
      void qc.invalidateQueries({ queryKey: ["gems"] });
    }
  }, [build?.status, data.exam.status]);
  const progress = running && (
    <BuildProgress stage={running.phase as BuildStage} startedAt={new Date(running.created_at).getTime()} expectedSeconds={running.expected_seconds} compact={data.cards.length > 0} />
  );

  // Memorization sets use the same home; only the study screen and the materials editor differ.
  const script = isScript(data.materials);

  // While more pages are added to a finished set, the cards stay usable below a small progress bar.
  if (data.exam.status !== "ready" && !(data.exam.status === "processing" && data.cards.length > 0))
    return (
      <main className="page">
        {spend.dialog}
        <div className="gummy-card flex flex-col items-center gap-3 py-10 text-center">
          {data.exam.status === "failed" ? <AlertCircle className="text-destructive" size={36} /> : null}
          <h1 className="text-lg font-extrabold">{data.exam.status === "failed" ? "We couldn't build this study set" : running ? "Building your study set" : "Not built yet"}</h1>
          {progress && <div className="w-full max-w-md px-4">{progress}</div>}
          {data.exam.error && (
            <p className="text-sm text-muted-foreground">
              {data.exam.error.includes("NOT_ENOUGH_GEMS") ? (
                <>This needs a few more BrainBucks. <Link to="/subscription">Top up</Link>, then tap Try again.</>
              ) : (
                data.exam.error
              )}
            </p>
          )}
          {!running && (
          <button
            className="gummy-btn"
            data-variant="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const q = await quote({ data: { examId } });
                if (!(await spend.confirmSpend(q.initial + (q.organizing ?? 0)))) return;
                const r = await retry({ data: { examId } });
                if (!r.ok) actionError(r.error, "We couldn't build this study set.");
                await qc.invalidateQueries({ queryKey: ["build", examId] });
                await qc.invalidateQueries({ queryKey: ["exam", examId] });
                await router.invalidate();
              } catch (e) { actionError(e, "We couldn't add those materials."); }
              finally { setBusy(false); }
            }}
          >
            <RefreshCw size={16} /> {busy ? "Starting…" : data.exam.status === "failed" ? "Try again" : "Build it"}
          </button>
          )}
        </div>
        <ClassManager courseId={data.exam.course_id} examId={examId} />
      </main>
    );

  const left = lp.daysLeft;
  const R = 52, C = 2 * Math.PI * R;
  const toggle = (p: "plan" | "notes" | "more") => setPanel(panel === p ? null : p);

  return (
    <main className="page today-home">
      <LowBalanceNudge />
      {progress && <div className="gummy-card mb-3 p-3">{progress}</div>}
      <section className="today-card" aria-label="Today">
        <h1 className="page-title today-title">{data.exam.title}</h1>
        <span className="today-lamby"><ClassArtwork title={data.exam.course?.title ?? data.exam.title} sample={data.exam.is_sample} /></span>
        <div className="today-ring" role="img" aria-label={`${todo} cards today. ${known} of ${total} known.`}>
          <svg viewBox="0 0 120 120" aria-hidden>
            <circle cx="60" cy="60" r={R} className="today-ring-track" />
            <circle cx="60" cy="60" r={R} className="today-ring-fill" strokeDasharray={C} strokeDashoffset={C * (1 - (total ? known / total : 0))} />
          </svg>
          <span className="today-n">{todo}</span>
          <span className="today-word">today</span>
        </div>
        <Link to={script ? "/exam/$examId/memorize" : "/exam/$examId/cards"} params={{ examId }} className="gummy-btn today-start" data-variant="primary">
          {todo > 0 ? "Start" : "Review"} <ChevronRight size={20} aria-hidden />
        </Link>
        <div className="today-stats">
          <Stat n={due} label="due" tone="due" />
          <Stat n={newCount} label="new" tone="new" />
          <Stat n={known} label="known" tone="known" />
        </div>
      </section>

      <div className="today-tools" role="group" aria-label="More for this class">
        <button type="button" className="today-tool" aria-label="Due date" title="Due date" aria-expanded={panel === "plan"} onClick={() => toggle("plan")}>
          <span className="today-tool-icon"><CalendarDays aria-hidden /></span><span className="today-tool-label">Due date</span>{left !== null && <small>{left <= 0 ? "today" : `${left}d`}</small>}<ChevronDown className="today-tool-chev" aria-hidden />
        </button>
        {panel === "plan" && <div className="today-panel animate-pop"><PlanCard examId={examId} /></div>}
        <button type="button" className="today-tool" aria-label="Materials" title="Materials" aria-expanded={panel === "notes"} onClick={() => toggle("notes")}>
          <span className="today-tool-icon"><NotebookText aria-hidden /></span><span className="today-tool-label">Materials</span><ChevronDown className="today-tool-chev" aria-hidden />
        </button>
        {panel === "notes" && <div className="today-panel animate-pop">{script
          ? <div className="gummy-card mt-4 p-4"><ScriptEditor examId={examId} courseId={data.exam.course_id} initialTitle={data.exam.title} initialText={data.materials.find((m) => m.mime === SCRIPT_MIME)?.extracted_text ?? ""} onSaved={async () => { await qc.invalidateQueries({ queryKey: ["exam", examId] }); await qc.invalidateQueries({ queryKey: ["courses"] }); toast.success("Saved. Your words are kept exactly as written."); }} /></div>
          : <NotesPanel examId={examId} {...(own ? { courseId: data.exam.course_id } : {})} materials={data.materials} />}</div>}
        <button type="button" className="today-tool" aria-label="More" title="More" aria-expanded={panel === "more"} onClick={() => toggle("more")}>
          <span className="today-tool-icon"><MoreHorizontal aria-hidden /></span><span className="today-tool-label">More</span><ChevronDown className="today-tool-chev" aria-hidden />
        </button>
      {panel === "more" && <div className="today-panel animate-pop">
        {!script && <Link to="/exam/$examId/sample-exam" params={{ examId }} className="gummy-btn mt-4 w-full">
          <ClipboardCheck size={18} /> Take a sample exam
        </Link>}
        <div className="gummy-card mt-4 flex items-center gap-3 p-4">
          <Target className="text-primary" />
          <p className="flex-1 text-sm font-extrabold">Daily goal</p>
          <NumberTicker label="Daily goal" value={s.dailyGoal} options={[5, 10, 15, 20, 25, 30, 40, 50]} onChange={(n) => { set({ dailyGoal: n }); void refreshPlanReminders(); }} />
        </div>
        {own && data.sections.length > 0 && <ChaptersCard examId={examId} />}
        <ClassManager courseId={data.exam.course_id} examId={examId} />
      </div>}
      </div>
    </main>
  );
}

/** Rename chapters (sections) of this exam. */
function ChaptersCard({ examId }: { examId: string }) {
  const { data } = useSuspenseQuery(examQuery(examId));
  const qc = useQueryClient();
  const rename = async (id: string, current: string) => {
    const t = window.prompt("Chapter name", current);
    if (!t?.trim() || t.trim() === current) return;
    const { error } = await supabase.from("sections").update({ title: t.trim() }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["exam", examId] });
  };
  return (
    <div className="gummy-card mt-4 p-4">
      <p className="mb-3 font-bold">Chapters</p>
      <ul className="space-y-2">
        {data.sections.map((sec) => (
          <li key={sec.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{sec.title}</span>
            <button className="gummy-icon sm" aria-label={`Rename ${sec.title}`} onClick={() => rename(sec.id, sec.title)}>
              <Pencil size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <div className="today-stat" data-tone={tone}>
      <p className="stat-n">{n}</p>
      <p className="today-stat-label">{label}</p>
    </div>
  );
}

const KINDS: { v: PlanKind; label: string }[] = [
  { v: "test", label: "Test" },
  { v: "exam", label: "Exam" },
  { v: "homework", label: "Homework" },
];

/** Due date + type. A close date switches to cram mode; a far one spreads new cards into daily sets. */
function PlanCard({ examId }: { examId: string }) {
  const { data } = useSuspenseQuery(examQuery(examId));
  const qc = useQueryClient();
  const savePlan = async (patch: { kind?: PlanKind; due_date?: string | null }) => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const next = { ...data.plan, ...patch };
    const { error } = await supabase
      .from("exam_plans")
      .upsert({ user_id: u.user.id, exam_id: examId, kind: next.kind, due_date: next.due_date, updated_at: new Date().toISOString() });
    if (error) return toast.error(error.message);
    await qc.invalidateQueries({ queryKey: ["exam", examId] });
    qc.invalidateQueries({ queryKey: ["due-dates"] });
    // Reminders follow the plan: reschedule them for the new date or kind.
    void refreshPlanReminders();
  };
  return (
    <div className="gummy-card mt-4 p-4">
      <div className="flex items-center gap-2">
        <CalendarDays size={18} className="text-primary" />
        <p className="flex-1 font-bold">When is it due?</p>
      </div>
      <div className="pill-row mt-3" role="group" aria-label="Type">
        {KINDS.map((k) => (
          <button key={k.v} className="pill" data-active={data.plan.kind === k.v} onClick={() => savePlan({ kind: k.v })}>
            {k.label}
          </button>
        ))}
      </div>
      <DateField
        className="gummy-input due-date-input mt-3"
        label="Due date"
        value={data.plan.due_date ?? ""}
        min={new Date().toISOString().slice(0, 10)}
        onChange={(v) => savePlan({ due_date: v || null })}
      />
    </div>
  );
}
