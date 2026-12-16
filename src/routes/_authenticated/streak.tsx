import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFedDays, useFedSnacks } from "@/lib/streak";
import { ALL_FOODS } from "@/lib/foods";
import { localDayKey } from "@/lib/checkin";
import { CheckInCard } from "@/components/study/CheckInCard";

export const Route = createFileRoute("/_authenticated/streak")({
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
          <button type="button" className="gummy-icon sm" aria-label="Next month" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={18} /></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, textAlign: "center" }}>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="text-xs text-muted-foreground">{d}</span>)}
          {cells.map((n, i) => {
            if (n === null) return <span key={i} />;
            const day = new Date(first.getFullYear(), first.getMonth(), n);
            const on = stats.days.has(key(day));
            const snack = ALL_FOODS.find((f) => f.id === snacks[localDayKey(day)]);
            return (
              <span key={i} className="streak-day" data-on={on} data-snack={Boolean(snack)}
                aria-label={snack ? `Day ${n}: fed Lamby a ${snack.label.toLowerCase()}` : on ? `Studied on day ${n}` : undefined}>
                {snack ? <><img src={snack.src} alt="" loading="lazy" /><small>{n}</small></> : n}
              </span>
            );
          })}
        </div>
      </section>
    </main>
  );
}
