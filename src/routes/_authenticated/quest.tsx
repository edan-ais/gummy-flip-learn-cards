import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Brain, ClipboardCheck, Flame, Gift, Headphones, Layers, PartyPopper, PenLine, Play, Plus, SlidersHorizontal, Target, Trophy, Users, Volume2, type LucideIcon } from "lucide-react";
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

/** Starter quests, shown a few at a time so the list never feels like a wall. */
const BATCH = 3;
const STARTERS: { name: string; Icon: LucideIcon; goal: number; to: "/courses" }[] = [
  { name: "Add a class", Icon: Plus, goal: 1, to: "/courses" },
  { name: "Make a flashcard set", Icon: Layers, goal: 1, to: "/courses" },
  { name: "Review 10 cards", Icon: Target, goal: 10, to: "/courses" },
  { name: "Listen to a podcast", Icon: Headphones, goal: 1, to: "/courses" },
  { name: "Try a memory drill", Icon: Brain, goal: 1, to: "/courses" },
  { name: "Draw on a card", Icon: PenLine, goal: 1, to: "/courses" },
  { name: "Use read aloud", Icon: Volume2, goal: 1, to: "/courses" },
  { name: "Take a practice exam", Icon: ClipboardCheck, goal: 1, to: "/courses" },
  { name: "Study 3 days in a row", Icon: Flame, goal: 3, to: "/courses" },
  { name: "Finish a whole deck", Icon: Trophy, goal: 1, to: "/courses" },
];

function Quests() {
  const [shown, setShown] = useState(BATCH);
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
          {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="plan-ring-fg" strokeWidth={w} fill="none" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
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
      {STARTERS.slice(0, shown - 1).map(({ name, Icon, goal, to }) => (
        <Link key={name} to={to} className="gummy-card plan-quest">
          <span className="plan-quest-icon"><Icon size={26} aria-hidden /></span>
          <span className="plan-quest-name">{name}</span>
          <span className="plan-quest-count">0 / {goal}</span>
          <span className="plan-quest-prize"><Gift size={22} aria-hidden /></span>
        </Link>
      ))}
      {shown - 1 < STARTERS.length && (
        <button type="button" className="gummy-btn plan-more" onClick={() => setShown(shown + BATCH)}>Show {Math.min(BATCH, STARTERS.length + 1 - shown)} more</button>
      )}
    </main>
  );
}
