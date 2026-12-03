import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Consecutive days studied, from review history. Today not studied yet keeps the streak alive until midnight. */
export function useStreak() {
  const q = useQuery({
    queryKey: ["streak"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("review_state").select("updated_at").limit(5000);
      const days = new Set((data ?? []).map((r) => dayKey(new Date(r.updated_at))));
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
