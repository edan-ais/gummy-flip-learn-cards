import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays, CircleCheck, Flag, MapPin, FlagTriangleRight } from "lucide-react";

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

type Stop = ExamRow & { total: number; reviewed: number };

function daysUntil(iso: string | null) {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

/* The roadmap is drawn as an actual map: a trail that winds down the page, one milestone
 * per exam, and a finish flag at the end. Nodes alternate sides (x in % of the trail SVG,
 * y in px, one STOP_H row per stop). */
const STOP_H = 190;
const NODE_Y = 70;
const nodeX = (i: number) => (i % 2 === 0 ? 22 : 78);

function trailSegment(x1: number, y1: number, x2: number, y2: number) {
  const midY = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
}

/** Each exam as a milestone on a winding trail: countdown to the exam date and how much of the deck you've reviewed. */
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
  const rows: Stop[] = q.data ?? [];

  // Walk the trail: stops behind you (past exam or fully reviewed) are done, the first
  // one still ahead is where you stand, the rest are further along.
  const firstAhead = rows.findIndex((e) => {
    const days = daysUntil(e.exam_date);
    const pct = e.total ? Math.min(1, e.reviewed / e.total) : 0;
    return pct < 1 && !(days != null && days < 0);
  });
  const stateOf = (e: Stop, i: number): "done" | "current" | "ahead" => {
    const days = daysUntil(e.exam_date);
    const pct = e.total ? Math.min(1, e.reviewed / e.total) : 0;
    if (pct >= 1 || (days != null && days < 0)) return "done";
    return i === firstAhead ? "current" : "ahead";
  };

  const points = rows.map((_, i) => ({ x: nodeX(i), y: NODE_Y + i * STOP_H }));
  const flag = { x: 50, y: NODE_Y + rows.length * STOP_H };
  const trailH = flag.y + 80;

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
      {rows.length > 0 && (
        <ol className="roadmap-map" style={{ minHeight: trailH }}>
          <svg className="map-trail" viewBox={`0 0 100 ${trailH}`} preserveAspectRatio="none" aria-hidden>
            {points.map((p, i) => {
              const next = points[i + 1] ?? flag;
              return (
                <path
                  key={rows[i].id}
                  d={trailSegment(p.x, p.y, next.x, next.y)}
                  className={stateOf(rows[i], i) === "done" ? "map-trail-done" : "map-trail-next"}
                />
              );
            })}
          </svg>
          {rows.map((e, i) => {
            const days = daysUntil(e.exam_date);
            const pct = e.total ? Math.min(1, e.reviewed / e.total) : 0;
            const state = stateOf(e, i);
            const x = nodeX(i);
            return (
              <li key={e.id} className={`map-stop ${x < 50 ? "left" : "right"} ${state} animate-rise`} style={{ minHeight: STOP_H, animationDelay: `${i * 60}ms` }}>
                <span
                  className={`map-node ${state}`}
                  style={{ left: `calc(${x}% - 32px)`, ...(state === "done" && e.course?.color ? { background: e.course.color } : {}) }}
                  aria-hidden
                >
                  {state === "done" ? <CircleCheck size={30} /> : state === "current" ? <Flag size={30} /> : <MapPin size={30} />}
                </span>
                <Link to="/exam/$examId" params={{ examId: e.id }} className="map-card gummy-card">
                  <div className="roadmap-head">
                    <p className="quest-title">{e.title}</p>
                    {e.course && <p className="profile-note">{e.course.title}</p>}
                  </div>
                  <p className="roadmap-when">
                    <CalendarDays size={15} aria-hidden />
                    {state === "current" && <strong className="map-here">You are here · </strong>}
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
          <li className="map-finish" style={{ top: flag.y - 28 }} aria-hidden>
            <FlagTriangleRight size={34} />
          </li>
        </ol>
      )}
    </main>
  );
}
