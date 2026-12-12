// "Maya just passed you on the leaderboard." - overtake detection job.
// Runs the design in docs/push-leaderboard.md: per-user friend-board snapshots in
// profiles.settings (no schema change), baseline run sends nothing, one push per
// overtake per friend per week, ties never notify. Inert without APNs config:
// sendPushToUser reports unconfigured and nothing goes out.
import { sendPushToUser } from "@/lib/push.server";

type TokenRow = { token: string; platform: string; updatedAt: string };
type Snapshot = { aheadOfMe: string[]; notified: Record<string, string> };
type Settings = Record<string, unknown> & {
  pushTokens?: TokenRow[];
  friends?: { ids?: string[] };
  rankSnapshot?: Snapshot;
};
type ProfileRow = { id: string; display_name: string | null; settings: Settings | null };

const DAY = 86_400_000;

/** ISO week key, for "once per friend per week" dedup. */
function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fday = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - fday + 3);
  const week = 1 + Math.round((t.getTime() - first.getTime()) / (7 * DAY));
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** America/Los_Angeles hour, for the 9:00-20:30 send window. */
function ptHour(d: Date): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hour12: false }).format(d)) % 24;
}

export type LeaderboardRun = { users: number; candidates: number; sent: number; baselined: number; outsideWindow: boolean };

export async function runLeaderboardPush(now = new Date()): Promise<LeaderboardRun> {
  const hour = ptHour(now);
  const inWindow = hour >= 9 && (hour < 20 || (hour === 20 && now.getMinutes() <= 30));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profiles } = await supabaseAdmin.from("profiles").select("id,display_name,settings").limit(1000);
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, (p.display_name ?? "").trim() || "A classmate"]));
  const week = isoWeek(now);
  const since = new Date(now.getTime() - 7 * DAY).toISOString();
  const { data: reviews } = await supabaseAdmin.from("review_state").select("user_id").gte("updated_at", since).limit(100000);
  const counts = new Map<string, number>();
  for (const r of reviews ?? []) counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);

  const summary: LeaderboardRun = { users: 0, candidates: 0, sent: 0, baselined: 0, outsideWindow: !inWindow };
  for (const p of (profiles ?? []) as ProfileRow[]) {
    const s = p.settings ?? {};
    if (!Array.isArray(s.pushTokens) || !s.pushTokens.length) continue;
    const friends = Array.isArray(s.friends?.ids) ? s.friends.ids : [];
    if (!friends.length) continue;
    summary.users++;
    const mine = counts.get(p.id) ?? 0;
    const aheadOfMe = friends.filter((f) => (counts.get(f) ?? 0) > mine).sort();
    const prev = s.rankSnapshot;
    const next: Snapshot = { aheadOfMe, notified: { ...(prev?.notified ?? {}) } };
    if (!prev) {
      summary.baselined++; // first run stores the baseline and sends nothing
    } else if (inWindow) {
      const passers = aheadOfMe.filter((f) => !prev.aheadOfMe.includes(f) && prev.notified?.[f] !== week);
      for (const f of passers) {
        summary.candidates++;
        const r = await sendPushToUser(p.id, "StudyLamb", `${nameOf.get(f) ?? "A classmate"} just passed you on the leaderboard.`);
        if (r.sent > 0 || !r.configured) {
          // Count as notified even while unconfigured, so enabling APNs later
          // does not replay a backlog of old overtakes.
          next.notified[f] = week;
          if (r.sent > 0) summary.sent++;
        }
      }
    }
    const changed = JSON.stringify(prev ?? null) !== JSON.stringify(next);
    if (changed) {
      await supabaseAdmin.from("profiles").upsert({ id: p.id, settings: { ...s, rankSnapshot: next } });
    }
  }
  return summary;
}
