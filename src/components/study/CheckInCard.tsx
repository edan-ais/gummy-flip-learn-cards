import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, Check, Gift, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { checkIn, getCheckin, openMysteryBox, resetTodayCheckin } from "@/lib/checkin.functions";
import { BOX_STREAK, localDayKey } from "@/lib/checkin";
import { ALL_FOODS, pickFoods } from "@/lib/foods";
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
  const reset = useServerFn(resetTodayCheckin);
  // Open the app with ?resetfeed=1 to feed Lamby again today (clears today's check-in and this device's "fed" flag).
  useEffect(() => {
    if (typeof window === "undefined" || !new URLSearchParams(window.location.search).has("resetfeed")) return;
    (async () => {
      try { await reset({ data: { today } }); } catch { /* ignore */ }
      try { Object.keys(localStorage).filter((k) => k === "studylamb.fedshown" || k.startsWith("studylamb.checkin.")).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
      window.location.replace(window.location.pathname);
    })();
  }, [reset, today]);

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
    <section className="gummy-card checkin-card" aria-label="Feed Lamby">
      <div className="checkin-head">
        <div>
          <h2 className="checkin-title">Feed Lamby</h2>
          <p className="checkin-sub">
            {c?.boxReady ? "Your mystery box is ready." : c?.checkedToday ? `${c.daysToBox} more ${c.daysToBox === 1 ? "day" : "days"} to your mystery box.` : `Feed Lamby ${BOX_STREAK} days in a row to win a mystery box.`}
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
      <LambyStage c={c} busy={busy} onFeed={onCheck} />
      {c?.boxReady && <Button className="gummy-btn w-full" data-variant="primary" onClick={onOpen} disabled={busy}><Gift size={18} aria-hidden /> Open mystery box</Button>}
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



const SEEN_KEY = "studylamb.fedshown";

/** Lamby waits with a thought bubble, munches when a snack is dropped on her, and grows rounder as the week goes. */
export function LambyStage({ c, busy, onFeed }: { c: CheckInData | undefined; busy: boolean; onFeed: () => void }) {
  const lamby = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [munch, setMunch] = useState(false);
  const foods = useMemo(() => pickFoods(localDayKey()), []);
  const [eating, setEating] = useState<string>(foods[0]?.id ?? "");
  const start = useRef<{ x: number; y: number; moved: boolean; id: string } | null>(null);
  const progress = c?.progress ?? 0;
  // Any tap in the app auto checks in, so also remember whether Lamby has been fed on screen today.
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem(SEEN_KEY) === localDayKey(); } catch { return false; } });
  const fed = Boolean(c?.checkedToday) && seen;
  const pose = munch ? "munch" : fed && c?.boxReady ? "party" : fed ? "happy" : "idle";
  const round = 1 + Math.min(progress, 7) * 0.028;

  const feed = (snack = foods[0]?.id ?? "") => {
    if (fed || busy || munch || !c) return;
    setEating(snack);
    setMunch(true);
    if (!c?.checkedToday) onFeed();
    try { localStorage.setItem(SEEN_KEY, localDayKey()); } catch { /* Storage can be disabled. */ }
    setTimeout(() => { setMunch(false); setSeen(true); }, EAT_MS);
  };
  const down = (id: string) => (e: React.PointerEvent) => {
    if (fed || busy) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, moved: false, id };
    setDrag({ id, x: 0, y: 0 });
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
    if (Math.hypot(dx, dy) > 8) start.current.moved = true;
    setDrag((d) => (d ? { ...d, x: dx, y: dy } : d));
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDrag(null);
    if (!s) return;
    const r = lamby.current?.getBoundingClientRect();
    const over = r && e.clientX >= r.left - 20 && e.clientX <= r.right + 20 && e.clientY >= r.top - 20 && e.clientY <= r.bottom + 20;
    if (!s.moved || over) feed(s.id);
  };

  return (
    <div className="lamby-feed" data-pose={pose}>
      <div className="lamby-feed-stage" ref={lamby} data-over={Boolean(drag)}>
        {pose === "munch"
          ? <EatingLamby snack={eating} scale={round} />
          : <span className="lamby-feed-wrap">
              <img className="lamby-feed-img" src={`/lamby/stickers/${pose === "idle" ? "eat" : "eat-yum"}.png`} alt={fed ? "Lamby is full and happy" : "Hungry Lamby"} draggable={false}
                style={{ transform: `scale(${round}, ${1 + (round - 1) / 2})` }} />
              
            </span>}
      </div>
      {!fed ? (
        <div className="lamby-snacks" role="group" aria-label="Snacks for Lamby">
          {foods.map(({ id, label, src }) => (
            <button key={id} type="button" className="lamby-snack" aria-label={`Feed Lamby a ${label.toLowerCase()}`} disabled={busy || !c}
              onPointerDown={down(id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDrag(null); }}
              style={drag?.id === id ? { transform: `translate(${drag.x}px, ${drag.y}px) scale(1.15)`, zIndex: 20 } : undefined} data-drag={drag?.id === id}>
              <img src={src} alt="" draggable={false} />
            </button>
          ))}
        </div>
      ) : (
        <p className="lamby-note">{c?.boxReady ? "Lamby is so happy! Open your box." : "Lamby is full and happy. See you tomorrow."}</p>
      )}
      {fed && <button type="button" className="lamby-reset" onClick={() => { window.location.assign(`${window.location.pathname}?resetfeed=1`); }}>Reset today (testing)</button>}
      {!fed && <p className="lamby-hint">Drag a snack to Lamby, or just tap it.</p>}
    </div>
  );
}

/** How long the eating animation runs (ms). Keep in sync with --eat in the stylesheet. */
export const EAT_MS = 4600;

/**
 * Lamby with her fork and knife chomps a snack: the snack flies to her mouth and vanishes, she chomps three times,
 * then bounces. Pure CSS. `frozenAt` pauses it at a moment (seconds), for previews.
 */
export function EatingLamby({ snack, scale = 1, frozenAt }: { snack: string; scale?: number; frozenAt?: number }) {
  const food = ALL_FOODS.find((x) => x.id === snack) ?? ALL_FOODS[0];
  const pause = frozenAt === undefined ? undefined : { animationDelay: `-${frozenAt}s`, animationPlayState: "paused" as const };
  if (frozenAt === undefined) {
    return (
      <span className="lamby-eat lamby-eat-clip" style={{ transform: `scale(${scale}, ${1 + (scale - 1) / 2})` }} role="img" aria-label="Lamby is eating">
        <video className="lamby-eat-video" src="/lamby/eat.mp4" poster="/lamby/eat.jpg" autoPlay muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback />
        <span className="lamby-eat-snack lamby-eat-snack-clip" aria-hidden>{food && <img src={food.src} alt="" draggable={false} />}</span>
      </span>
    );
  }
  return (
    <span className="lamby-eat" style={{ transform: `scale(${scale}, ${1 + (scale - 1) / 2})` }} role="img" aria-label="Lamby is eating">
      <span className="lamby-eat-body" style={pause}>
        <img className="lamby-eat-img" src="/lamby/stickers/eat.png" alt="" draggable={false} style={pause} />
        {(["open", "chew", "yum"] as const).map((f) => <img key={f} className={`lamby-eat-img lamby-eat-${f}`} src={`/lamby/stickers/eat-${f}.png`} alt="" draggable={false} style={pause} />)}
      </span>
      <span className="lamby-eat-snack" style={pause} aria-hidden>{food && <img src={food.src} alt="" draggable={false} />}</span>
      <span className="lamby-eat-pop" style={pause} aria-hidden><Sparkles size={28} /></span>
    </span>
  );
}
