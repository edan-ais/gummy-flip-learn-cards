import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { QUESTS, QUEST_PRIZE, questsFor, type QuestId } from "./quests";
import { levelFor } from "./levels";

const dayKey = (d: Date) => `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;

async function progress(userId: string): Promise<Record<QuestId, number>> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const mine = await db.from("exams").select("id").eq("owner_id", userId).eq("is_sample", false).limit(2000);
  const examIds = (mine.data ?? []).map((e) => e.id);
  const inExams = examIds.length ? examIds : ["00000000-0000-0000-0000-000000000000"];
  const [classes, notes, podcasts, attempts, personal, reviews, rs, prof] = await Promise.all([
    count(db.from("courses").select("id", { count: "exact", head: true }).eq("owner_id", userId).eq("is_sample", false)),
    count(db.from("materials").select("id", { count: "exact", head: true }).in("exam_id", inExams)),
    count(db.from("podcasts").select("id", { count: "exact", head: true }).in("exam_id", inExams)),
    count(db.from("exam_attempts").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("finished", true)),
    count(db.from("personal_notes").select("id", { count: "exact", head: true }).eq("user_id", userId)),
    count(db.from("study_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "review")),
    db.from("review_state").select("updated_at").eq("user_id", userId).limit(5000),
    db.from("profiles").select("settings").eq("id", userId).maybeSingle(),
  ]);
  const checkin = ((prof.data?.settings as Record<string, unknown> | null)?.checkin ?? {}) as { days?: string[] };
  const days = new Set([
    ...(rs.data ?? []).map((r) => dayKey(new Date(r.updated_at))),
    ...(checkin.days ?? []).map((k) => dayKey(new Date(`${k}T00:00:00Z`))),
  ]);
  // Best run of straight days (the quest is a one-time goal, so the best run counts).
  const ts = [...days].map((k) => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m, d); }).sort((a, b) => a - b);
  let best = 0, run = 0, prev = 0;
  for (const t of ts) { run = prev && Math.round((t - prev) / 86_400_000) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  return { class: classes, set: examIds.length, notes, reviews10: reviews, reviews50: reviews, podcast: podcasts, exam: attempts, note: personal, streak3: best, streak7: best };
}

async function claimed(userId: string): Promise<string[]> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("profiles").select("settings").eq("id", userId).maybeSingle();
  const q = ((data?.settings as Record<string, unknown> | null)?.quests ?? {}) as { claimed?: string[] };
  return Array.isArray(q.claimed) ? q.claimed : [];
}

async function questList(userId: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.auth.admin.getUserById(userId);
  return questsFor(levelFor(data.user?.user_metadata?.age));
}

const view = async (userId: string) => {
  const [list, p, c] = await Promise.all([questList(userId), progress(userId), claimed(userId)]);
  return list.map((q) => ({ id: q.id, name: q.name, goal: q.goal, value: Math.min(p[q.id], q.goal), claimed: c.includes(q.id) }));
};

export const getQuests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => view(context.userId));

/** Claim a finished quest's prize. Checked here on the server and credited once per quest. */
export const claimQuest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.enum(QUESTS.map((q) => q.id) as [QuestId, ...QuestId[]]) }).parse(d))
  .handler(async ({ data, context }) => {
    const quest = (await questList(context.userId)).find((q) => q.id === data.id)!;
    const p = await progress(context.userId);
    if (p[quest.id] < quest.goal) throw new Error("That quest isn't finished yet.");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.rpc("credit_gems", {
      _user: context.userId,
      _amount: QUEST_PRIZE,
      _reason: `Quest: ${quest.name}`,
      _ref: `quest:${context.userId}:${quest.id}` as unknown as string,
    });
    if (error && !/duplicate|gem_ledger_ref_uniq/i.test(error.message)) throw new Error("Couldn't add your prize. Please try again.");
    const { data: prof } = await db.from("profiles").select("settings").eq("id", context.userId).maybeSingle();
    const settings = ((prof?.settings as Record<string, unknown> | null) ?? {}) as Record<string, unknown>;
    const done = new Set<string>(((settings.quests as { claimed?: string[] } | undefined)?.claimed) ?? []);
    done.add(quest.id);
    await db.from("profiles").upsert({ id: context.userId, settings: { ...settings, quests: { claimed: [...done] } } as never });
    return { ok: true, amount: QUEST_PRIZE, already: Boolean(error) };
  });
