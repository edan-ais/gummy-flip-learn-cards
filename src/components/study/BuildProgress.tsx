import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { formatRemaining } from "@/lib/progress-estimate";

export type BuildStage = "upload" | "queued" | "reading" | "writing" | "saving";
const STEPS = ["Upload your materials", "Read your pages", "Write cards and questions"];
/** Share of the bar given to the upload, so the bar never jumps back when the building starts. */
const UPLOAD_SHARE = 15;

type Props = {
  stage: BuildStage;
  /** Upload stage: fraction of files sent (0..1). */
  uploaded?: number;
  /** Build stage: when the server started, and its estimate for the whole build. */
  startedAt?: number;
  expectedSeconds?: number;
  compact?: boolean;
};

/** The one loading screen for making a study set, from the first file to the finished cards. */
export function BuildProgress({ stage, uploaded = 0, startedAt, expectedSeconds = 0, compact = false }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const uploading = stage === "upload";
  const elapsed = startedAt ? Math.max(0, (now - startedAt) / 1000) : 0;
  const late = !uploading && expectedSeconds > 0 && elapsed > expectedSeconds;
  const pct = Math.round(
    uploading ? uploaded * UPLOAD_SHARE : UPLOAD_SHARE + Math.min(1, expectedSeconds ? elapsed / expectedSeconds : 0) * (95 - UPLOAD_SHARE),
  );
  const step = uploading ? 0 : stage === "writing" || stage === "saving" ? 2 : 1;
  const time = uploading
    ? "Keep StudyLamb open while your files upload."
    : late
      ? `Taking longer than usual (${Math.max(1, Math.round(elapsed / 60))} min so far). Still working.`
      : formatRemaining(elapsed, expectedSeconds);
  return (
    <div className={`task-progress${compact ? " compact" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Building your study set">
      <div className="task-progress-top">
        <span className="task-progress-label">{STEPS[step]}</span>
        <span className="task-progress-pct">{pct}%</span>
      </div>
      <div className="task-progress-track"><span style={{ width: `${pct}%` }} /></div>
      <div className="task-progress-meta"><span>{time}</span></div>
      {!compact && (
        <ol className="mt-3 space-y-1 text-left text-sm">
          {STEPS.map((s, i) => (
            <li key={s} className={`flex items-center gap-2 ${i === step ? "font-bold" : "text-muted-foreground"}`}>
              {i < step ? <Check size={16} aria-hidden /> : i === step ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <span className="inline-block w-4" />}
              {s}
            </li>
          ))}
        </ol>
      )}
      {!uploading && <p className="mt-3 text-sm text-muted-foreground">You can leave this screen or close the app. Lamby keeps building.</p>}
    </div>
  );
}
