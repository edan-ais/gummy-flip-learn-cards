import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const FRIEND_INVITE_PRIZE = 10;
type Settings = Record<string, unknown> & { friends?: { ids?: string[]; nudges?: { from: string; at: string }[]; lastNudge?: Record<string, string> }; checkin?: { days?: string[] }; avatar?: string };

const getDb = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const DAY = 86_400_000;

async function readSettings(db: Awaited<ReturnType<typeof getDb>>, id: string): Promise<Settings> {
  const { data } = await db.from("profiles").select("settings").eq("id", id).maybeSingle();
  return ((data?.settings as Settings | null) ?? {}) as Settings;
}
async function writeSettings(db: Awaited<ReturnType<typeof getDb>>, id: string, s: Settings) {
  await db.from("profiles").upsert({ id, settings: s as never });
}
const friendIds = (s: Settings) => (Array.isArray(s.friends?.ids) ? s.friends!.ids! : []);

/** Day numbers (days since epoch, shifted to the person's local time) the user studied or fed Lamby. */
async function studyDays(db: Awaited<ReturnType<typeof getDb>>, id: string, s: Settings, tz: number) {
  const { data } = await db.from("review_state").select("updated_at").eq("user_id", id).limit(5000);
  const days = new Set<number>();
  const weekAgo = Date.now() - 7 * DAY;
  let week = 0;
  for (const r of data ?? []) {
    const t = new Date(r.updated_at).getTime();
    days.add(Math.floor((t - tz * 60_000) / DAY));
    if (t >= weekAgo) week++;
  }
  for (const k of s.checkin?.days ?? []) { const t = Date.parse(`${k}T00:00:00Z`); if (!Number.isNaN(t)) days.add(Math.floor(t / DAY)); }
  return { days, week };
}
const streakOf = (days: Set<number>, today: number) => {
  let n = 0, d = today;
  if (!days.has(d)) d--;
  while (days.has(d)) { n++; d--; }
  return n;
};
async function person(db: Awaited<ReturnType<typeof getDb>>, id: string, tz: number) {
  const s = await readSettings(db, id);
  const { data: prof } = await db.from("profiles").select("display_name").eq("id", id).maybeSingle();
  let name = (prof?.display_name ?? "").trim();
  if (!name) {
    const { data } = await db.auth.admin.getUserById(id);
    name = String(data.user?.user_metadata?.name ?? data.user?.email?.split("@")[0] ?? "Friend");
  }
  const { days, week } = await studyDays(db, id, s, tz);
  const today = Math.floor((Date.now() - tz * 60_000) / DAY);
  return { id, name, avatar: typeof s.avatar === "string" ? s.avatar : null, streak: streakOf(days, today), studiedToday: days.has(today), week, days, daysCount: days.size };
}

const tzInput = z.object({ tz: z.number().min(-900).max(900).default(0) });

/** Me, my friends, their streaks and who studied today. tz is Date.getTimezoneOffset(). */
export const getFriends = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => tzInput.parse(d))
  .handler(async ({ data, context }) => {
    const db = await getDb();
    const mine = await readSettings(db, context.userId);
    const me = await person(db, context.userId, data.tz);
    const today = Math.floor((Date.now() - data.tz * 60_000) / DAY);
    const friends = await Promise.all(friendIds(mine).map((id) => person(db, id, data.tz)));
    const nudgers = new Map(friends.map((f) => [f.id, f.name]));
    const nudges = (mine.friends?.nudges ?? []).filter((n) => Date.now() - Date.parse(n.at) < 2 * DAY).map((n) => ({ from: n.from, name: nudgers.get(n.from) ?? "A friend", at: n.at }));
    const lastNudge = mine.friends?.lastNudge ?? {};
    const strip = ({ days, ...p }: Awaited<ReturnType<typeof person>>) => p;
    return {
      me: strip(me),
      friends: friends.map((f) => {
        // Together streak: days in a row both of you studied.
        let together = 0, d = today;
        if (!(me.days.has(d) && f.days.has(d))) d--;
        while (me.days.has(d) && f.days.has(d)) { together++; d--; }
        return { ...strip(f), together };
      }),
      nudges,
      lastNudge,
    };
  });

/** Someone opened my invite link. Make us friends, and pay the inviter 10 BrainBucks once per friend. */
export const acceptInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inviter: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const me = context.userId, them = data.inviter;
    if (me === them) return { ok: false as const, reason: "self" };
    const db = await getDb();
    const { data: exists } = await db.auth.admin.getUserById(them);
    if (!exists.user) return { ok: false as const, reason: "missing" };
    const [a, b] = await Promise.all([readSettings(db, me), readSettings(db, them)]);
    const add = (s: Settings, id: string): Settings => ({ ...s, friends: { ...(s.friends ?? {}), ids: [...new Set([...friendIds(s), id])].slice(0, 500) } });
    const already = friendIds(a).includes(them);
    await Promise.all([writeSettings(db, me, add(a, them)), writeSettings(db, them, add(b, me))]);
    if (!already) {
      const { error } = await db.rpc("credit_gems", { _user: them, _amount: FRIEND_INVITE_PRIZE, _reason: "Friend joined from your invite", _ref: `friend:${them}:${me}` as unknown as string });
      if (error && !/duplicate|gem_ledger_ref_uniq/i.test(error.message)) console.error("friend prize failed", error.message);
      // Push: your invitee joined. Inert until the APNs sender is configured.
      void import("@/lib/push.server").then(({ sendPushToUser }) =>
        sendPushToUser(them, "StudyLamb", "Your friend just joined StudyLamb. Study together?")).catch(() => undefined);
    }
    const p = await person(db, them, 0);
    return { ok: true as const, already, name: p.name };
  });

/** A gentle "let's study" poke. One per friend per 20 hours. */
export const nudgeFriend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ friendId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await getDb();
    const mine = await readSettings(db, context.userId);
    if (!friendIds(mine).includes(data.friendId)) throw new Error("That person isn't your friend yet.");
    const last = mine.friends?.lastNudge?.[data.friendId];
    if (last && Date.now() - Date.parse(last) < 20 * 3_600_000) return { ok: false as const, reason: "soon" };
    const theirs = await readSettings(db, data.friendId);
    const now = new Date().toISOString();
    const nudges = [...(theirs.friends?.nudges ?? []), { from: context.userId, at: now }].slice(-20);
    await writeSettings(db, data.friendId, { ...theirs, friends: { ...(theirs.friends ?? {}), nudges } });
    await writeSettings(db, context.userId, { ...mine, friends: { ...(mine.friends ?? {}), lastNudge: { ...(mine.friends?.lastNudge ?? {}), [data.friendId]: now } } });
    return { ok: true as const };
  });

export const clearNudges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await getDb();
    const s = await readSettings(db, context.userId);
    await writeSettings(db, context.userId, { ...s, friends: { ...(s.friends ?? {}), nudges: [] } });
    return { ok: true };
  });

export const removeFriend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ friendId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await getDb();
    for (const [id, other] of [[context.userId, data.friendId], [data.friendId, context.userId]] as const) {
      const s = await readSettings(db, id);
      await writeSettings(db, id, { ...s, friends: { ...(s.friends ?? {}), ids: friendIds(s).filter((x) => x !== other) } });
    }
    return { ok: true };
  });

/** Copy one of my classes (exams, sections, cards, questions) into a friend's account. */
export const shareClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ courseId: z.string().uuid(), friendId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await getDb();
    const mine = await readSettings(db, context.userId);
    if (!friendIds(mine).includes(data.friendId)) throw new Error("That person isn't your friend yet.");
    const { data: course } = await db.from("courses").select("*").eq("id", data.courseId).eq("owner_id", context.userId).eq("is_sample", false).maybeSingle();
    if (!course) throw new Error("Couldn't find that class.");
    const { data: nc, error: ce } = await db.from("courses").insert({ title: course.title, color: course.color, owner_id: data.friendId, is_sample: false }).select("id").single();
    if (ce || !nc) throw new Error("Couldn't share that class. Please try again.");
    const { data: exams } = await db.from("exams").select("*").eq("course_id", course.id).eq("is_sample", false);
    let cards = 0;
    for (const ex of exams ?? []) {
      const { data: ne } = await db.from("exams").insert({ course_id: nc.id, title: ex.title, exam_date: ex.exam_date, status: ex.status, owner_id: data.friendId, is_sample: false }).select("id").single();
      if (!ne) continue;
      const { data: secs } = await db.from("sections").select("*").eq("exam_id", ex.id).order("position");
      const map = new Map<string, string>();
      for (const s of secs ?? []) {
        const { data: ns } = await db.from("sections").insert({ exam_id: ne.id, title: s.title, summary: s.summary, position: s.position }).select("id").single();
        if (ns) map.set(s.id, ns.id);
      }
      const { data: cs } = await db.from("cards").select("*").eq("exam_id", ex.id);
      if (cs?.length) { await db.from("cards").insert(cs.map((c) => ({ exam_id: ne.id, section_id: c.section_id ? map.get(c.section_id) ?? null : null, q: c.q, a: c.a, position: c.position, source: c.source }))); cards += cs.length; }
      const { data: qs } = await db.from("questions").select("*").eq("exam_id", ex.id);
      if (qs?.length) await db.from("questions").insert(qs.map((q) => ({ exam_id: ne.id, section_id: q.section_id ? map.get(q.section_id) ?? null : null, q: q.q, a: q.a, position: q.position })));
    }
    // Push: a class was shared with you. Inert until the APNs sender is configured.
    void import("@/lib/push.server").then(({ sendPushToUser }) =>
      sendPushToUser(data.friendId, "StudyLamb", "A classmate shared a card set with you.")).catch(() => undefined);
    return { ok: true, cards, title: course.title };
  });

const shortName = (n: string) => {
  const p = n.trim().split(/\s+/).filter(Boolean);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] ?? "Learner";
};

/** Everyone's reviews over the last 7 days, top 25 plus my own place. Names are shortened. */
export const getRanks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await getDb();
    const since = new Date(Date.now() - 7 * DAY).toISOString();
    const [{ data, error: reviewsError }, { data: hiddenProfiles, error: visibilityError }] = await Promise.all([
      db.from("review_state").select("user_id").gte("updated_at", since).limit(100000),
      db.from("profiles").select("id").eq("settings->>hidePublicRank", "true"),
    ]);
    if (reviewsError || visibilityError) throw new Error("Couldn't load public rankings.");
    // The private profile setting hides demo accounts without affecting login or study data.
    const hiddenIds = new Set((hiddenProfiles ?? []).map(({ id }) => id));
    const counts = new Map<string, number>();
    for (const r of data ?? []) {
      if (!hiddenIds.has(r.user_id)) counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);
    }
    const all = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const myIdx = all.findIndex(([id]) => id === context.userId);
    const top = all.slice(0, 25);
    const ids = new Set(top.map(([id]) => id));
    ids.add(context.userId);
    const { data: profs } = await db.from("profiles").select("id,display_name,settings").in("id", [...ids]);
    const byId = new Map((profs ?? []).map((p) => [p.id, p]));
    const make = (id: string, score: number) => {
      const p = byId.get(id);
      const s = (p?.settings as Settings | null) ?? {};
      return { id, name: id === context.userId ? "You" : shortName(p?.display_name || "Learner"), avatar: typeof s.avatar === "string" ? s.avatar : null, score, you: id === context.userId };
    };
    const rows = top.map(([id, n]) => make(id, n));
    const me = make(context.userId, counts.get(context.userId) ?? 0);
    if (!ids.has(context.userId) || myIdx < 0) { if (!rows.some((r) => r.you)) rows.push(me); }
    rows.sort((a, b) => b.score - a.score);
    return { rows, total: all.length };
  });
