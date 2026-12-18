import { playSoundCue } from "@/lib/sound-cues";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QUESTS, QUEST_PRIZE, type QuestId } from "@/lib/quests";
import { claimQuest, getQuests } from "@/lib/quests.functions";
import { ClipboardCheck, FileText, Flame, Gift, Headphones, Layers, PartyPopper, PenLine, Play, Plus, SlidersHorizontal, Target, Trophy, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/settings";
import { useTodayReviews } from "@/lib/streak";

export const Route = createFileRoute("/_authenticated/quest")({
  staticData: { sitemap: false },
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

/** Starter quests are counted on the server; a few show at a time so the list never feels like a wall. */
const BATCH = 3;
const ICONS: Record<QuestId, LucideIcon> = {
  class: Plus, set: Layers, notes: FileText, reviews10: Target, reviews50: Target, podcast: Headphones, exam: ClipboardCheck, note: PenLine, streak3: Flame, streak7: Trophy,
};

function Quests() {
  const [shown, setShown] = useState(BATCH);
  const qc = useQueryClient();
  const load = useServerFn(getQuests);
  const claim = useServerFn(claimQuest);
  const [busy, setBusy] = useState<string | null>(null);
  const qs = useQuery({ queryKey: ["quests"], staleTime: 15_000, queryFn: () => load() });
  const rows = (qs.data ?? QUESTS.map((q) => ({ id: q.id, value: 0, claimed: false })))
    .map((r) => ({ ...r, ...QUESTS.find((q) => q.id === r.id)! }))
    .filter((r) => !r.claimed)
    .sort((a, b) => Number(b.value >= b.goal) - Number(a.value >= a.goal));
  const take = async (id: QuestId) => {
    setBusy(id);
    try {
      const r = await claim({ data: { id } });
      playSoundCue("quest");
      toast.success(`+${r.amount} BrainBucks`);
      await qc.invalidateQueries({ queryKey: ["quests"] });
      await qc.invalidateQueries({ queryKey: ["gems"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't claim that. Try again."); }
    finally { setBusy(null); }
  };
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
        <span className="plan-chest" data-done={done}><img src="/lamby/present.webp" alt="" draggable={false} /></span>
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
      {rows.slice(0, shown - 1).map(({ id, name, goal, value }) => {
        const Icon = ICONS[id];
        const ready = value >= goal;
        return (
          <div key={id} className="gummy-card plan-quest">
            <span className="plan-quest-icon"><Icon size={26} aria-hidden /></span>
            <span className="plan-quest-name">{name}</span>
            {ready
              ? <button type="button" className="gummy-btn plan-claim" data-variant="primary" disabled={busy === id} onClick={() => void take(id)}><Gift size={18} aria-hidden /> +{QUEST_PRIZE}</button>
              : <><span className="plan-quest-count">{value} / {goal}</span><span className="plan-quest-prize"><Gift size={22} aria-hidden /></span></>}
          </div>
        );
      })}
      {shown - 1 < rows.length && (
        <button type="button" className="gummy-btn plan-more" onClick={() => setShown(shown + BATCH)}>Show {Math.min(BATCH, rows.length + 1 - shown)} more</button>
      )}
    </main>
  );
}
