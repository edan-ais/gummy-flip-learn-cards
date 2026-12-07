import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { checkIn } from "./checkin.functions";
import { localDayKey } from "./checkin";

/**
 * Any action in the app counts as the day's check-in: the first tap, key press or screen touch each day.
 * The server still decides (one check-in per day, device date within a day of the server's), so this only saves a tap.
 */
export function useAutoCheckIn(userId: string) {
  const qc = useQueryClient();
  const send = useServerFn(checkIn);
  useEffect(() => {
    const store = `studylamb.checkin.${userId}`;
    let busy = false;
    const done = () => { try { return localStorage.getItem(store) === localDayKey(); } catch { return false; } };
    if (done()) return;
    const run = async () => {
      const today = localDayKey();
      if (busy || done()) return;
      busy = true;
      try {
        const r = await send({ data: { today } });
        try { localStorage.setItem(store, today); } catch { /* Storage can be disabled. */ }
        qc.setQueryData(["checkin", today], r);
        if (r.boxReady && r.progress >= 7) toast.success("Day 7! Your mystery box is ready on the Streak page.");
        remove();
      } catch { /* Try again on the next action. */ } finally { busy = false; }
    };
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    const remove = () => events.forEach((e) => window.removeEventListener(e, run));
    events.forEach((e) => window.addEventListener(e, run, { passive: true }));
    return remove;
  }, [userId, qc, send]);
}
