import { useEffect, useState } from "react";
import { Banknote } from "lucide-react";
import { estimatedFraction, formatRemaining } from "@/lib/progress-estimate";

type Props = {
  label: string;
  startedAt: number;
  estSeconds: number;
  /** Real progress already measured (0..1), e.g. files uploaded. */
  floor?: number;
  /** Estimated BrainBucks this task uses. */
  cost?: number;
  compact?: boolean;
  unknownOrganizing?: boolean;
};

/** Progress bar with percent, time left and BrainBucks estimate, used instead of spinners for long work. */
export function TaskProgress({ label, startedAt, estSeconds, floor = 0, cost, compact = false, unknownOrganizing = false }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const pct = Math.round(estimatedFraction(elapsed, estSeconds, floor) * 100);
  return (
    <div className={`task-progress${compact ? " compact" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="task-progress-top">
        <span className="task-progress-label">{label}</span>
        <span className="task-progress-pct">{pct}%</span>
      </div>
      <div className="task-progress-track"><span style={{ width: `${pct}%` }} /></div>
      <div className="task-progress-meta">
        <span>{formatRemaining(elapsed, estSeconds)}</span>
        {cost != null && cost > 0 && (
          <span className="task-progress-cost"><Banknote size={14} aria-hidden /> {unknownOrganizing ? "Starts at" : "About"} {cost} BrainBucks</span>
        )}
      </div>
      {unknownOrganizing && <p className="text-xs text-muted-foreground">Organizing costs extra after the pages are read; the amount depends on how much text they contain.</p>}
    </div>
  );
}
