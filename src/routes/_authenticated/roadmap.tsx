import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays } from "lucide-react";

export const Route = createFileRoute("/_authenticated/roadmap")({
  component: Roadmap,
});

type ExamRow = {
  id: string;
  title: string;
  exam_date: string | null;
  is_sample: boolean;
  course: { title: string; color: string } | null;
};

function daysUntil(iso: string | null) {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

/** Each exam as a milestone: countdown to the exam date and how much of the deck you've reviewed. */
function Roadmap() {
  const q = useQuery({
    queryKey: ["roadmap"],
    queryFn: async () => {
      const { data: exams } = await supabase
        .from("exams")
        .select("id,title,exam_date,is_sample, course:courses(title,color)")
        .order("exam_date", { ascending: true, nullsFirst: false });
      const rows = (exams ?? []) as unknown as ExamRow[];
      const out = await Promise.all(
        rows.map(async (e) => {
          const [cards, reviewed] = await Promise.all([
            supabase.from("cards").select("id", { count: "exact", head: true }).eq("exam_id", e.id),
            supabase.from("review_state").select("item_id", { count: "exact", head: true }).eq("exam_id", e.id),
          ]);
          return { ...e, total: cards.count ?? 0, reviewed: reviewed.count ?? 0 };
        }),
      );
      return out;
    },
  });
  const rows = q.data ?? [];
  return (
    <main className="page roadmap-page">
      {!q.data && <p className="profile-note">Loading your roadmap…</p>}
      {q.data && rows.length === 0 && (
        <div className="gummy-card animate-rise">
          <p className="quest-title">No exams yet</p>
          <p className="profile-note">Make a class and your study roadmap appears here.</p>
          <Link to="/courses" className="gummy-btn mt-4 w-full" data-variant="primary">New class</Link>
        </div>
      )}
      <ol className="roadmap-list">
        {rows.map((e, i) => {
          const days = daysUntil(e.exam_date);
          const pct = e.total ? Math.min(1, e.reviewed / e.total) : 0;
          return (
            <li key={e.id} className="roadmap-item animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
              <Link to="/exam/$examId" params={{ examId: e.id }} className="roadmap-card gummy-card">
                <div className="roadmap-head">
                  <p className="quest-title">{e.title}</p>
                  {e.course && <p className="profile-note">{e.course.title}</p>}
                </div>
                <p className="roadmap-when">
                  <CalendarDays size={15} aria-hidden />
                  {days == null
                    ? "No exam date set"
                    : days < 0
                      ? `Exam was ${-days} day${-days === 1 ? "" : "s"} ago`
                      : days === 0
                        ? "Exam is today!"
                        : `Exam in ${days} day${days === 1 ? "" : "s"}`}
                </p>
                <div className="quest-track" role="progressbar" aria-valuenow={e.reviewed} aria-valuemax={e.total} aria-label={`${e.reviewed} of ${e.total} cards reviewed`}>
                  <span className="quest-fill" style={{ width: `${pct * 100}%` }} />
                  <span className="quest-count">{e.reviewed} / {e.total} cards</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
