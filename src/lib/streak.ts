import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCheckin } from "@/lib/checkin.functions";
import { localDayKey } from "@/lib/checkin";
import { supabase } from "@/integrations/supabase/client";

/** Days the student fed Lamby (local dates), so feeding counts toward the streak like studying does. */
export function useFedDays() {
  const get = useServerFn(getCheckin);
  const today = localDayKey();
  const q = useQuery({ queryKey: ["checkin", today], staleTime: 30_000, queryFn: () => get({ data: { today } }) });
  return ((q.data as { days?: string[] } | undefined)?.days ?? []).map((k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); });
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Consecutive days studied, from review history. Today not studied yet keeps the streak alive until midnight. */
export function useStreak() {
  const fed = useFedDays();
  const fedSig = fed.map((d) => d.getTime()).join(",");
  const q = useQuery({
    queryKey: ["streak", fedSig],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("review_state").select("updated_at").limit(5000);
      const days = new Set([...(data ?? []).map((r) => dayKey(new Date(r.updated_at))), ...fed.map(dayKey)]);
      let streak = 0;
      const d = new Date();
      if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
      while (days.has(dayKey(d))) {
        streak++;
        d.setDate(d.getDate() - 1);
      }
      return streak;
    },
  });
  return q.data ?? null;
}

/** Reviews done today, for the daily quest and top bar. */
export function useTodayReviews() {
  const q = useQuery({
    queryKey: ["today-reviews"],
    staleTime: 30_000,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { count } = await supabase
        .from("study_events")
        .select("id", { count: "exact", head: true })
        .eq("kind", "review")
        .gte("created_at", start.toISOString());
      return count ?? 0;
    },
  });
  return q.data ?? 0;
}

/** The snack fed to Lamby on each day (YYYY-MM-DD -> food id), for the streak calendar. */
export function useFedSnacks(): Record<string, string> {
  const get = useServerFn(getCheckin);
  const today = localDayKey();
  const q = useQuery({ queryKey: ["checkin", today], staleTime: 30_000, queryFn: () => get({ data: { today } }) });
  return (q.data as { foods?: Record<string, string> } | undefined)?.foods ?? {};
}
