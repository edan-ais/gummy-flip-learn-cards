import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Gift, Lock, Sparkles, Banknote } from "lucide-react";
import { toast } from "sonner";
import { checkIn, getCheckin, openMysteryBox } from "@/lib/checkin.functions";
import { BOX_STREAK, localDayKey } from "@/lib/checkin";
import { StudyDialog } from "./StudyDialog";
import { Button } from "@/components/ui/button";

/** Daily check-in: seven straight days earn a mystery box with a random amount of BrainBucks. */
export function CheckInCard() {
  const qc = useQueryClient();
  const get = useServerFn(getCheckin);
  const doCheckIn = useServerFn(checkIn);
  const open = useServerFn(openMysteryBox);
  const today = localDayKey();
  const q = useQuery({ queryKey: ["checkin", today], staleTime: 30_000, queryFn: () => get({ data: { today } }) });
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<null | { stage: "shake" | "won"; amount: number | null }>(null);
  const c = q.data;

  const check = async () => {
    setBusy(true);
    try {
      const r = await doCheckIn({ data: { today } });
      qc.setQueryData(["checkin", today], r);
      toast.success(r.boxReady ? "Checked in. Your mystery box is ready!" : "Checked in for today.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't check in. Please try again."); }
    finally { setBusy(false); }
  };

  const openBox = async () => {
    if (busy) return;
    setBusy(true);
    setReveal({ stage: "shake", amount: null });
    try {
      const [r] = await Promise.all([open({ data: { today } }), new Promise((ok) => setTimeout(ok, 1400))]);
      qc.setQueryData(["checkin", today], r);
      qc.invalidateQueries({ queryKey: ["gems"] });
      setReveal({ stage: "won", amount: r.amount });
    } catch (e) {
      setReveal(null);
      toast.error(e instanceof Error ? e.message : "Couldn't open the box. Please try again.");
    } finally { setBusy(false); }
  };

  return <CheckInView c={c} busy={busy} reveal={reveal} onCheck={check} onOpen={openBox} onClose={() => setReveal(null)} />;
}

export type CheckInData = { progress: number; checkedToday: boolean; boxReady: boolean; daysToBox: number; lastBox: { date: string; amount: number } | null };
type Reveal = null | { stage: "shake" | "won"; amount: number | null };

export function CheckInView({ c, busy, reveal, onCheck, onOpen, onClose }: {
  c: CheckInData | undefined; busy: boolean; reveal: Reveal; onCheck: () => void; onOpen: () => void; onClose: () => void;
}) {
  const progress = c?.progress ?? 0;
  return (
    <section className="gummy-card checkin-card" aria-label="Daily check-in">
      <div className="checkin-head">
        <div>
          <h2 className="checkin-title">Daily check-in</h2>
          <p className="checkin-sub">
            {c?.boxReady ? "Your mystery box is ready." : c?.checkedToday ? `${c.daysToBox} more ${c.daysToBox === 1 ? "day" : "days"} to your mystery box.` : `Use the app ${BOX_STREAK} days in a row to win a mystery box.`}
          </p>
        </div>
        <span className="checkin-box" data-ready={Boolean(c?.boxReady)} aria-hidden>{c?.boxReady ? <Gift size={34} /> : <Lock size={30} />}</span>
      </div>
      <ol className="checkin-days" aria-label={`${progress} of ${BOX_STREAK} days`}>
        {Array.from({ length: BOX_STREAK }, (_, i) => (
          <li key={i} data-on={i < progress} data-today={i === progress - 1 && Boolean(c?.checkedToday)}>
            {i < progress ? <Check size={16} strokeWidth={3} aria-hidden /> : i + 1}
          </li>
        ))}
      </ol>
      {c?.boxReady
        ? <Button className="gummy-btn w-full" data-variant="primary" onClick={onOpen} disabled={busy}><Gift size={18} aria-hidden /> Open mystery box</Button>
        : <Button className="gummy-btn w-full" data-variant="primary" onClick={onCheck} disabled={busy || !c || c.checkedToday}>
            {c?.checkedToday ? <><Check size={18} aria-hidden /> Checked in today</> : "Check in now"}
          </Button>}
      {c?.lastBox && <p className="checkin-last"><Banknote size={14} aria-hidden /> Last box: {c.lastBox.amount} BrainBucks</p>}

      <StudyDialog open={reveal !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }} celebration={reveal?.stage === "won"}
        title={reveal?.stage === "won" ? "You won!" : "Opening your box"}
        description={reveal?.stage === "won" ? "Added to your BrainBucks." : "Shaking it open..."}>
        <div className="mystery-stage" data-stage={reveal?.stage}>
          {reveal?.stage === "won"
            ? <div className="mystery-prize"><Sparkles size={26} aria-hidden /><span>{reveal.amount ?? "?"}</span><small>BrainBucks</small></div>
            : <div className="mystery-gift" aria-hidden><Gift size={96} /></div>}
        </div>
        {reveal?.stage === "won" && <Button className="gummy-btn w-full" data-variant="primary" onClick={onClose}>Nice</Button>}
      </StudyDialog>
    </section>
  );
}
