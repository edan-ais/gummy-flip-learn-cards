import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type ReactNode } from "react";
import { ClipboardCheck, RefreshCw, Target, AlertCircle, Pencil, Check, ChevronDown, ChevronRight, Clock, MoreHorizontal, NotebookText, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { TaskProgress } from "@/components/study/TaskProgress";
import { studySetSeconds } from "@/lib/progress-estimate";
import { actionError } from "@/lib/gems-client";
import { examQuery } from "@/lib/exam-data";
import { mastery } from "@/lib/srs";
import { useSettings } from "@/lib/settings";
import { processExam } from "@/lib/study.functions";
import { LowBalanceNudge } from "@/lib/gems-client";
import { todayCount, type PlanKind } from "@/lib/pacing";
import { NotesPanel } from "@/components/study/NotesPanel";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays } from "lucide-react";
import { isScript, SCRIPT_MIME } from "@/lib/scripts";
import { ScriptEditor } from "@/components/study/ScriptEditor";
import { Button } from "@/components/ui/button";
import { ClassManager } from "@/components/study/ClassManager";
import { NumberTicker } from "@/components/study/NumberTicker";
import { DateField } from "@/components/study/DateField";

export const Route = createFileRoute("/_authenticated/exam/$examId/")({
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
  const retry = useServerFn(processExam);
  const [busy, setBusy] = useState(false);
  const [editingScript, setEditingScript] = useState(false);
  const [panel, setPanel] = useState<null | "plan" | "notes" | "more">(null);
  const now = new Date();
  const due = data.cards.filter((c) => {
    const st = data.states.get(c.id);
    return st && new Date(st.due_at) <= now;
  }).length;
  const newCount = data.cards.filter((c) => !data.states.has(c.id)).length;
  const known = data.cards.filter((c) => mastery(data.states.get(c.id)) === "known").length;
  const own = !data.exam.is_sample;

  if (isScript(data.materials)) return <main className="page">
    <h1 className="page-title">{data.exam.title}</h1>
    <div className="mt-4 flex flex-wrap gap-2"><Link to="/exam/$examId/memorize" params={{ examId }} className="gummy-btn">Memorize</Link><Link to="/exam/$examId/podcast" params={{ examId }} className="gummy-chip">Listen</Link><Button variant="outline" className="gummy-chip" onClick={() => setEditingScript(!editingScript)}><Pencil size={16} /> {editingScript ? "Cancel edit" : "Edit script"}</Button></div>
    <div className="mt-5">{editingScript ? <ScriptEditor examId={examId} courseId={data.exam.course_id} initialTitle={data.exam.title} initialText={data.materials.find((m) => m.mime === SCRIPT_MIME)?.extracted_text ?? ""} onSaved={async () => { await qc.invalidateQueries({ queryKey: ["exam", examId] }); await qc.invalidateQueries({ queryKey: ["courses"] }); setEditingScript(false); toast.success("Script saved."); }} /> : <p className="whitespace-pre-wrap leading-relaxed">{data.materials.find((m) => m.mime === SCRIPT_MIME)?.extracted_text}</p>}</div>
    <ClassManager courseId={data.exam.course_id} examId={examId} />
  </main>;

  if (data.exam.status !== "ready")
    return (
      <main className="page">
        <div className="gummy-card flex flex-col items-center gap-3 py-10 text-center">
          {data.exam.status === "failed" ? <AlertCircle className="text-destructive" size={36} /> : null}
          <h1 className="text-lg font-extrabold">{data.exam.status === "failed" ? "We couldn't build this study set" : "Building your study set"}</h1>
          {data.exam.status !== "failed" && (
            <div className="w-full max-w-md px-4">
              <TaskProgress label="Reading and organizing" startedAt={new Date(data.exam.created_at).getTime()} estSeconds={studySetSeconds(data.materials.map(() => 1024 * 1024))} />
            </div>
          )}
          {data.exam.error && (
            <p className="text-sm text-muted-foreground">
              {data.exam.error.includes("NOT_ENOUGH_GEMS") ? (
                <>This needs a few more BrainBucks. <Link to="/subscription">Top up</Link>, then tap Try again.</>
              ) : (
                data.exam.error
              )}
            </p>
          )}
          <button
            className="gummy-btn"
            data-variant="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await retry({ data: { examId } });
              setBusy(false);
              if (!r.ok) actionError(r.error, "We couldn't build this study set.");
              qc.invalidateQueries({ queryKey: ["exam", examId] });
              router.invalidate();
            }}
          >
            <RefreshCw size={16} /> {busy ? "Working…" : "Try again"}
          </button>
        </div>
        <ClassManager courseId={data.exam.course_id} examId={examId} />
      </main>
    );

  const total = data.cards.length;
  const todo = todayCount(data.pace, due, newCount, s.dailyGoal);
  const left = data.pace.mode === "open" ? null : data.pace.days;
  const R = 52, C = 2 * Math.PI * R;
  const toggle = (p: "plan" | "notes" | "more") => setPanel(panel === p ? null : p);

  return (
    <main className="page today-home">
      <LowBalanceNudge />
      <h1 className="page-title">{data.exam.title}</h1>

      <section className="today-card" aria-label="Today">
        <img src="/lamby/stickers/happy.png" alt="" width={440} height={520} className="today-lamby" />
        <div className="today-ring" role="img" aria-label={`${todo} cards today. ${known} of ${total} known.`}>
          <svg viewBox="0 0 120 120" aria-hidden>
            <circle cx="60" cy="60" r={R} className="today-ring-track" />
            <circle cx="60" cy="60" r={R} className="today-ring-fill" strokeDasharray={C} strokeDashoffset={C * (1 - (total ? known / total : 0))} />
          </svg>
          <span className="today-n">{todo}</span>
          <span className="today-word">today</span>
        </div>
        <Link to="/exam/$examId/cards" params={{ examId }} className="gummy-btn today-start" data-variant="primary">
          {todo > 0 ? "Start" : "Review"} <ChevronRight size={20} aria-hidden />
        </Link>
        <div className="today-stats">
          <Stat n={due} label="due" tone="due"><Clock aria-hidden /></Stat>
          <Stat n={newCount} label="new" tone="new"><Sparkles aria-hidden /></Stat>
          <Stat n={known} label="known" tone="known"><Check aria-hidden /></Stat>
        </div>
      </section>

      <div className="today-tools" role="group" aria-label="More for this class">
        <button type="button" className="today-tool" aria-label="Due date" title="Due date" aria-expanded={panel === "plan"} onClick={() => toggle("plan")}>
          <span className="today-tool-icon"><CalendarDays aria-hidden /></span><span className="today-tool-label">Due date</span>{left !== null && <small>{left <= 0 ? "today" : `${left}d`}</small>}<ChevronDown className="today-tool-chev" aria-hidden />
        </button>
        {panel === "plan" && <div className="today-panel animate-pop"><PlanCard examId={examId} /></div>}
        <button type="button" className="today-tool" aria-label="Notes" title="Notes" aria-expanded={panel === "notes"} onClick={() => toggle("notes")}>
          <span className="today-tool-icon"><NotebookText aria-hidden /></span><span className="today-tool-label">Notes</span><ChevronDown className="today-tool-chev" aria-hidden />
        </button>
        {panel === "notes" && <div className="today-panel animate-pop"><NotesPanel examId={examId} materials={data.materials} /></div>}
        <button type="button" className="today-tool" aria-label="More" title="More" aria-expanded={panel === "more"} onClick={() => toggle("more")}>
          <span className="today-tool-icon"><MoreHorizontal aria-hidden /></span><span className="today-tool-label">More</span><ChevronDown className="today-tool-chev" aria-hidden />
        </button>
      {panel === "more" && <div className="today-panel animate-pop">
        <Link to="/exam/$examId/sample-exam" params={{ examId }} className="gummy-btn mt-4 w-full">
          <ClipboardCheck size={18} /> Take a sample exam
        </Link>
        <div className="gummy-card mt-4 flex items-center gap-3 p-4">
          <Target className="text-primary" />
          <p className="flex-1 text-sm font-extrabold">Daily goal</p>
          <NumberTicker label="Daily goal" value={s.dailyGoal} options={[5, 10, 15, 20, 25, 30, 40, 50]} onChange={(n) => set({ dailyGoal: n })} />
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

function Stat({ n, label, tone, children }: { n: number; label: string; tone: string; children: ReactNode }) {
  return (
    <div className="today-stat" data-tone={tone}>
      <span className="today-stat-icon">{children}</span>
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
    qc.invalidateQueries({ queryKey: ["exam", examId] });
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
