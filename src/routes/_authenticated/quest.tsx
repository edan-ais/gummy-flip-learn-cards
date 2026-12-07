import { createFileRoute } from "@tanstack/react-router";
import { Gift, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/settings";
import { useTodayReviews } from "@/lib/streak";
import { CheckInCard } from "@/components/study/CheckInCard";

export const Route = createFileRoute("/_authenticated/quest")({
  head: () => ({ meta: [
    { title: "Daily quests · StudyLamb" },
    { name: "description", content: "Follow your daily study goal in StudyLamb." },
    { property: "og:title", content: "Daily quests · StudyLamb" },
    { property: "og:description", content: "Follow your daily study goal in StudyLamb." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Quests,
});

function Quests() {
  const { s } = useSettings();
  const today = useTodayReviews();
  const pct = Math.min(1, today / Math.max(1, s.dailyGoal));
  return (
    <main className="page quest-page">
      <div className="quest-banner animate-rise">
        <img src="/lamby/celebrating.jpg" alt="" className="quest-lamby" draggable={false} />
      </div>

      <h2 className="eyebrow quest-label">Check-in</h2>
      <CheckInCard />

      <h2 className="eyebrow quest-label">Daily quest</h2>
      <section className="gummy-card quest-card">
        <div className="quest-row">
          <div className="min-w-0 flex-1">
            <p className="quest-title">Complete your daily goal</p>
            <div className="quest-track" role="progressbar" aria-valuenow={today} aria-valuemax={s.dailyGoal} aria-label={`${today} of ${s.dailyGoal} reviews`}>
              <span className="quest-fill" style={{ width: `${pct * 100}%` }} />
              <span className="quest-count">{today} / {s.dailyGoal}</span>
            </div>
          </div>
          <span className="quest-chest" aria-hidden>{pct >= 1 ? <PartyPopper size={38} aria-hidden /> : <Gift size={38} aria-hidden />}</span>
        </div>
      </section>

      <h2 className="eyebrow quest-label">Friends quest</h2>
      <section className="gummy-card quest-card">
        <div className="quest-row">
          <div className="min-w-0 flex-1">
            <p className="quest-title">Follow your first friend</p>
            <div className="quest-track">
              <span className="quest-fill" style={{ width: "0%" }} />
              <span className="quest-count">0 / 1</span>
            </div>
          </div>
          <span className="quest-chest" aria-hidden><Gift size={38} aria-hidden /></span>
        </div>
        <button className="gummy-btn mt-3 w-full" data-variant="primary" onClick={() => toast.info("Friends are coming soon!")}>
          Find a friend
        </button>
      </section>

      <h2 className="eyebrow quest-label">Upcoming</h2>
      <section className="gummy-card quest-card quest-upcoming">
        <p className="quest-muted">Revealed tomorrow</p>
        <div className="quest-track"><span className="quest-fill" style={{ width: "0%" }} /></div>
        <p className="quest-muted">Revealed in 3 days</p>
        <div className="quest-track"><span className="quest-fill" style={{ width: "0%" }} /></div>
      </section>
    </main>
  );
}
