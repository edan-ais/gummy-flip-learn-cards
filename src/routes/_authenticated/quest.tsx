import { createFileRoute, Link } from "@tanstack/react-router";
import { Gift, Lock, PartyPopper, Play, SlidersHorizontal, Users } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/settings";
import { useTodayReviews } from "@/lib/streak";

export const Route = createFileRoute("/_authenticated/quest")({
  head: () => ({ meta: [
    { title: "My Plan · StudyLamb" },
    { name: "description", content: "Follow your daily study goal in StudyLamb." },
    { property: "og:title", content: "My Plan · StudyLamb" },
    { property: "og:description", content: "Follow your daily study goal in StudyLamb." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Quests,
});

function Quests() {
  const { s, set } = useSettings();
  const today = useTodayReviews();
  const goal = Math.max(1, s.dailyGoal);
  const pct = Math.min(1, today / goal);
  const left = Math.max(0, goal - today);
  const done = pct >= 1;
  const size = 240, w = 20, r = (size - w) / 2, C = 2 * Math.PI * r;
  return (
    <main className="page quest-page plan-page">
      <div className="plan-ring" role="progressbar" aria-valuenow={today} aria-valuemax={goal} aria-label={`${today} of ${goal} cards`}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} className="plan-ring-bg" strokeWidth={w} fill="none" />
          <circle cx={size / 2} cy={size / 2} r={r} className="plan-ring-fg" strokeWidth={w} fill="none" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        </svg>
        <span className="plan-chest">{done ? <PartyPopper size={84} aria-hidden /> : <Gift size={84} aria-hidden />}</span>
      </div>
      <p className="plan-big">{done ? "Chest earned" : `${left} cards left`}</p>
      <p className="plan-sub">{done ? `${today} cards today` : "to open today's chest"}</p>
      <Link to="/courses" className="gummy-btn plan-start" data-variant="primary"><Play size={22} aria-hidden /> {done ? "Keep going" : "Start"}</Link>

      <div className="gummy-card plan-goal">
        <span className="plan-goal-label"><SlidersHorizontal size={20} aria-hidden /> Daily goal</span>
        <div className="plan-goal-row">
          {[10, 20, 40].map((n) => (
            <button key={n} type="button" className="plan-goal-btn" data-on={s.dailyGoal === n} aria-pressed={s.dailyGoal === n} onClick={() => set({ dailyGoal: n })}>{n}</button>
          ))}
        </div>
      </div>

      <h2 className="eyebrow quest-label">More quests</h2>
      <button type="button" className="gummy-card plan-quest" onClick={() => toast.info("Friends are coming soon!")}>
        <span className="plan-quest-icon" data-c="green"><Users size={26} aria-hidden /></span>
        <span className="plan-quest-name">Follow a friend</span>
        <span className="plan-quest-count">0 / 1</span>
        <span className="plan-quest-prize"><Gift size={22} aria-hidden /></span>
      </button>
      <div className="gummy-card plan-quest plan-quest-locked" aria-label="More quests coming soon">
        <span className="plan-quest-icon"><Lock size={26} aria-hidden /></span>
        <span className="plan-quest-name">Coming soon</span>
        <span className="plan-quest-prize"><Gift size={22} aria-hidden /></span>
      </div>
    </main>
  );
}
