import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFedDays, useFedSnacks } from "@/lib/streak";
import { ALL_FOODS } from "@/lib/foods";
import { localDayKey } from "@/lib/checkin";
import { CheckInCard } from "@/components/study/CheckInCard";
import { planDueDates } from "@/lib/smart-reminders";
import { CalendarDays, ClipboardCheck, Layers } from "lucide-react";

const KIND_WORD = { exam: "Exam", test: "Test", homework: "Homework" } as const;

/** Everything studied in one month, read a page at a time so busy months are complete. */
async function monthActivity(from: Date, to: Date) {
  const events: { exam_id: string; created_at: string }[] = [];
  for (let page = 0; page < 20; page++) {
    const { data } = await supabase.from("study_events").select("exam_id,created_at").eq("kind", "review")
      .gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).order("created_at").order("id").range(page * 1000, page * 1000 + 999);
    events.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const [{ data: attempts }, { data: exams }] = await Promise.all([
    supabase.from("exam_attempts").select("exam_id,results,created_at").eq("finished", true).gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).limit(500),
    supabase.from("exams").select("id,title").limit(200),
  ]);
  const title = new Map((exams ?? []).map((e) => [e.id, e.title]));
  const days: Record<string, { cards: Record<string, number>; practice: { title: string; right: number; of: number }[] }> = {};
  const day = (iso: string) => (days[localDayKey(new Date(iso))] ??= { cards: {}, practice: [] });
  for (const e of events) { const t = title.get(e.exam_id) ?? "A class"; const d = day(e.created_at); d.cards[t] = (d.cards[t] ?? 0) + 1; }
  for (const a of attempts ?? []) {
    const marks = Object.values((a.results ?? {}) as Record<string, unknown>);
    day(a.created_at).practice.push({ title: title.get(a.exam_id) ?? "A class", right: marks.filter((m) => m === true || m === "ok").length, of: marks.length });
  }
  return days;
}

export const Route = createFileRoute("/_authenticated/streak")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Streak · StudyLamb" },
    { name: "description", content: "Your StudyLamb study streak." },
    { property: "og:title", content: "Streak · StudyLamb" },
    { property: "og:description", content: "Your StudyLamb study streak." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: StreakPage,
});

const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function StreakPage() {
  const q = useQuery({
    queryKey: ["streak-days"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("review_state").select("updated_at").limit(5000);
      return (data ?? []).map((r) => new Date(r.updated_at));
    },
  });
  const fed = useFedDays();
  const snacks = useFedSnacks();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string>(localDayKey());
  const dueQ = useQuery({ queryKey: ["due-dates"], staleTime: 60_000, queryFn: planDueDates });
  const stats = useMemo(() => {
    const all = [...(q.data ?? []), ...fed];
    const days = new Set(all.map(key));
    const d = new Date();
    if (!days.has(key(d))) d.setDate(d.getDate() - 1);
    let current = 0;
    while (days.has(key(d))) { current++; d.setDate(d.getDate() - 1); }
    const sorted = [...new Set(all.map((x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()))].sort((a, b) => a - b);
    let best = 0, run = 0, prev = 0;
    for (const t of sorted) {
      run = prev && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = t;
    }
    return { days, current, best, total: sorted.length };
  }, [q.data, fed]);

  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const monthQ = useQuery({
    queryKey: ["streak-month", first.getFullYear(), first.getMonth()],
    staleTime: 60_000,
    queryFn: () => monthActivity(first, new Date(first.getFullYear(), first.getMonth() + 1, 1)),
  });
  const dueOn = (k: string) => (dueQ.data ?? []).filter((d) => d.date === k);
  // Let the calendar go forward as far as the furthest due date.
  const lastDue = (dueQ.data ?? []).map((d) => d.date).sort().at(-1);
  const maxOffset = lastDue ? Math.max(0, (Number(lastDue.slice(0, 4)) - today.getFullYear()) * 12 + Number(lastDue.slice(5, 7)) - 1 - today.getMonth()) : 0;
  const pickedDate = (() => { const [y, m, d] = picked.split("-").map(Number); return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1); })();
  const act = monthQ.data?.[picked];
  const cardTotal = Object.values(act?.cards ?? {}).reduce((a, b) => a + b, 0);
  const pickedSnack = ALL_FOODS.find((f) => f.id === snacks[picked]);
  const pickedDue = dueOn(picked);
  const inMonth = pickedDate.getFullYear() === first.getFullYear() && pickedDate.getMonth() === first.getMonth();
  const future = picked > localDayKey();
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];

  return (
    <main className="page streak-page">
      <section className="gummy-card streak-hero animate-rise" style={{ textAlign: "center", padding: 24 }}>
        <Star size={Math.min(44 + stats.current * 2, 96)} className="streak-star" aria-hidden fill="currentColor"
          style={{ filter: `drop-shadow(0 0 ${Math.min(4 + stats.current, 18)}px rgba(247, 183, 49, ${Math.min(0.35 + stats.current * 0.05, 0.95)}))`, transition: "all .3s ease" }} />
        <div className="font-display" style={{ fontSize: 56, fontWeight: 800, lineHeight: 1 }}>{stats.current}</div>
        <p className="text-muted-foreground">{stats.current === 1 ? "day streak" : "day streak"}</p>
        <p className="text-sm" style={{ marginTop: 8 }}>
          {stats.current > 0 ? "Study or feed Lamby every day to keep it going." : "Study or feed Lamby today to start a streak."}
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: 32, marginTop: 16 }}>
          <div><strong style={{ fontSize: 22 }}>{stats.best}</strong><div className="text-xs text-muted-foreground">Best streak</div></div>
          <div><strong style={{ fontSize: 22 }}>{stats.total}</strong><div className="text-xs text-muted-foreground">Days studied</div></div>
        </div>
      </section>
      <div style={{ marginTop: 12 }}><CheckInCard /></div>
      <section className="gummy-card" style={{ padding: 16, marginTop: 12 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <button type="button" className="gummy-icon sm" aria-label="Previous month" onClick={() => setOffset(offset - 1)}><ChevronLeft size={18} /></button>
          <strong>{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong>
          <button type="button" className="gummy-icon sm" aria-label="Next month" disabled={offset >= maxOffset} onClick={() => setOffset(offset + 1)}><ChevronRight size={18} /></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, textAlign: "center" }}>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="text-xs text-muted-foreground">{d}</span>)}
          {cells.map((n, i) => {
            if (n === null) return <span key={i} />;
            const day = new Date(first.getFullYear(), first.getMonth(), n);
            const k = localDayKey(day);
            const on = stats.days.has(key(day)) || Boolean(monthQ.data?.[k]);
            const snack = ALL_FOODS.find((f) => f.id === snacks[k]);
            const due = dueOn(k);
            const what = [snack ? `fed Lamby a ${snack.label.toLowerCase()}` : on ? "studied" : "", due.length ? `${due.map((d) => d.title).join(", ")} due` : ""].filter(Boolean).join(", ");
            return (
              <button type="button" key={i} className="streak-day" data-on={on} data-snack={Boolean(snack)} data-due={due.length > 0} data-picked={picked === k}
                aria-pressed={picked === k} aria-label={`${day.toLocaleDateString(undefined, { month: "long", day: "numeric" })}${what ? `: ${what}` : ""}`} onClick={() => setPicked(k)}>
                {snack ? <><img src={snack.src} alt="" loading="lazy" /><small>{n}</small></> : n}
              </button>
            );
          })}
        </div>
        {inMonth && <div className="streak-detail" aria-live="polite">
          <h2>{pickedDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h2>
          <ul>
            {pickedDue.map((d) => <li key={d.examId} data-tone="due"><CalendarDays aria-hidden /><span><b>{d.title}</b> · {KIND_WORD[d.kind]} due</span></li>)}
            {pickedSnack && <li><img src={pickedSnack.src} alt="" /><span>Fed Lamby a {pickedSnack.label.toLowerCase()}</span></li>}
            {cardTotal > 0 && <li><Layers aria-hidden /><span><b>{cardTotal} {cardTotal === 1 ? "card" : "cards"} reviewed</b>
              {Object.entries(act?.cards ?? {}).map(([t, n]) => <small key={t}>{t} · {n}</small>)}</span></li>}
            {(act?.practice ?? []).map((a, i) => <li key={i}><ClipboardCheck aria-hidden /><span><b>Practice exam · {a.right} of {a.of}</b><small>{a.title}</small></span></li>)}
            {!pickedDue.length && !pickedSnack && !cardTotal && !(act?.practice.length) && <li data-tone="empty"><span>{monthQ.isLoading ? "Looking…" : future ? "Nothing planned yet." : "A rest day."}</span></li>}
          </ul>
        </div>}
      </section>
    </main>
  );
}
