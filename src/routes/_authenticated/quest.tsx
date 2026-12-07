import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Gift, PartyPopper } from "lucide-react";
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
  const { s, set } = useSettings();
  const today = useTodayReviews();
  const pct = Math.min(1, today / Math.max(1, s.dailyGoal));
  return (
    <main className="page quest-page">
      <h2 className="eyebrow quest-label">Check-in</h2>
      <CheckInCard />

      <h2 className="eyebrow quest-label">My Plan</h2>
      <section className="gummy-card settings-card ask-card" aria-label="My Plan">
        <p className="ask-q">How much do you want to study each day?</p>
        <div className="ask-row">
          {[{ n: 10, t: "A little" }, { n: 20, t: "A good amount" }, { n: 40, t: "A lot" }].map((o) => (
            <button key={o.n} type="button" className="ask-btn" data-on={s.dailyGoal === o.n} aria-pressed={s.dailyGoal === o.n} onClick={() => set({ dailyGoal: o.n })}>{o.t}</button>
          ))}
        </div>
        <p className="quest-muted">That is {s.dailyGoal} flashcards a day. You can change it any time.</p>
      </section>

      <h2 className="eyebrow quest-label">Daily quest</h2>
      <Link to="/courses" className="gummy-card quest-card quest-link" aria-label="Daily quest. Pick a class to start reviewing flashcards">
        <div className="quest-row">
          <div className="min-w-0 flex-1">
            <p className="quest-title">{pct >= 1 ? "Daily goal done" : `Review ${s.dailyGoal} flashcards today`}</p>
            <p className="quest-muted">{pct >= 1 ? `You reviewed ${today} cards today.` : `${Math.max(0, s.dailyGoal - today)} to go. Flip through any deck to count reviews. Change it in My Plan above.`}</p>
            <div className="quest-track" role="progressbar" aria-valuenow={today} aria-valuemax={s.dailyGoal} aria-label={`${today} of ${s.dailyGoal} card reviews`}>
              <span className="quest-fill" style={{ width: `${pct * 100}%` }} />
              <span className="quest-count">{today} / {s.dailyGoal} cards</span>
            </div>
          </div>
          <span className="quest-chest" aria-hidden>{pct >= 1 ? <PartyPopper size={38} aria-hidden /> : <Gift size={38} aria-hidden />}</span>
        </div>
        <p className="quest-go">{pct >= 1 ? "Keep studying" : "Pick a class and start"} <ChevronRight size={16} aria-hidden /></p>
      </Link>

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

      <h2 className="eyebrow quest-label">More quests</h2>
      <section className="gummy-card quest-card quest-upcoming">
        <p className="quest-muted">Coming soon. New daily quests will show up here, each with a clear goal and a prize.</p>
      </section>
    </main>
  );
}
