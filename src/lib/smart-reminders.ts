// State-aware local reminders. Everything here is scheduled at app open and
// recomputed on the next open, so the text is true as of the last session.
// Study progress only changes while the app is open, and every open
// reschedules, so nothing here can go stale while the app is closed.
// Events that can happen while the app is closed (cards or audio finishing
// server-side, friend and class activity) are NOT here: those need real push.
import { LEVELS, levelFor } from "./levels";
import { supabase } from "@/integrations/supabase/client";
import { ALL_FOODS } from "@/lib/foods";
import { type CheckinState } from "@/lib/checkin";
import { lessonPlan, type PlanKind } from "@/lib/pacing";
import { type ReviewState } from "@/lib/srs";
import { refreshReminders, remindersOn, type DueDate } from "@/lib/reminders";

/** Every due date the student has set: the plan on a class, or the exam's own date when no plan was saved. */
export async function planDueDates(): Promise<(DueDate & { examId: string; kind: PlanKind })[]> {
  const [{ data: exams }, { data: plans }] = await Promise.all([
    supabase.from("exams").select("id,title,exam_date,is_sample").limit(200),
    supabase.from("exam_plans").select("exam_id,kind,due_date").limit(200),
  ]);
  const plan = new Map((plans ?? []).map((p) => [p.exam_id, p]));
  return (exams ?? []).flatMap((e) => {
    const p = plan.get(e.id);
    const date = p ? p.due_date : e.is_sample ? null : e.exam_date;
    return date ? [{ examId: e.id, title: e.title, date: String(date).slice(0, 10), kind: ((p?.kind as PlanKind | undefined) ?? "exam") }] : [];
  });
}

/** Reschedule every reminder from the current plans. Call when a due date, kind or daily count changes, and on app open. */
export async function refreshPlanReminders(): Promise<void> {
  if (!isNative()) return;
  try {
    await refreshReminders(await planDueDates());
    await refreshSmartReminders(remindersOn());
  } catch { /* stay quiet: reminders are best effort */ }
}

type Cap = { isNativePlatform?: () => boolean };
const isNative = () => Boolean((window as unknown as { Capacitor?: Cap }).Capacitor?.isNativePlatform?.());

const T = "StudyLamb";
export const SMART_IDS = Array.from({ length: 10 }, (_, i) => 7200 + i);
const [ID_DUE, ID_PACE, ID_PRACTICE, ID_DIGEST, ID_IDLE, ID_BREAKIN, ID_QUIET, ID_STREAK, ID_BOX, ID_FOOD] = SMART_IDS;
export const TEST_ID = 7299;
const FLAGS = "studylamb.smartReminders";

export type SmartInput = {
  now: Date;
  todayReviews: number;
  dailyGoal: number;
  checkedInToday: boolean;
  streak: number;
  dueTotal: number;
  dueTopClass: string | null; // set when every due card belongs to one class
  dueShared: boolean;
  nextExam: { title: string; date: Date } | null;
  lastPractice: { pct: number; finishedAt: Date } | null;
  week: { sessions: number; cards: number; practice: number };
  idleNote: { weekday: string; flag: string } | null;
  breakIn: { title: string; flag: string } | null;
  newFood: { label: string; flag: string } | null;
};

export type SmartNote = { id: number; body: string; at: Date };

const at = (base: Date, dayOffset: number, hour: number, minute: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Which state-aware reminders should exist right now. Pure, so tests pin every trigger to its copy. */
export function planSmartReminders(i: SmartInput): SmartNote[] {
  const notes: SmartNote[] = [];
  const now = i.now;

  // Cards due: count covers everything due by the fire time, so the overnight rollover is already included.
  if (i.dueTotal > 0) {
    const body = i.dueTopClass && !i.dueShared
      ? `${i.dueTotal} ${i.dueTopClass} cards are due today. A quick review keeps them fresh.`
      : `${i.dueTotal} cards are due today across your classes. A quick review keeps them fresh.`;
    notes.push({ id: ID_DUE, body, at: at(now, 1, 9, 0) });
  }

  // Exam pacing: only same-day, only when part-done, so the numbers can never belong to the wrong day.
  if (i.nextExam && i.todayReviews > 0 && i.todayReviews < i.dailyGoal && now < at(now, 0, 16, 30)) {
    const left = i.dailyGoal - i.todayReviews;
    notes.push({
      id: ID_PACE,
      body: `${i.todayReviews} of ${i.dailyGoal} cards done. ${left} more keeps you on pace for ${WEEKDAYS[i.nextExam.date.getDay()]}'s ${i.nextExam.title}.`,
      at: at(now, 0, 17, 0),
    });
  }

  // Practice retake: the last finished practice is a day and a half old.
  if (i.lastPractice && now.getTime() - i.lastPractice.finishedAt.getTime() > 36 * 3_600_000) {
    const day = now < at(now, 0, 16, 30) ? 0 : 1;
    notes.push({ id: ID_PRACTICE, body: `Last practice exam: ${i.lastPractice.pct}%. One more round moves the number.`, at: at(now, day, 17, 0) });
  }

  // Weekly digest: scheduled only close to Sunday so the week it describes is the week that just happened.
  if (i.week.cards > 0 && now.getDay() >= 5) {
    const day = at(now, 7 - now.getDay(), 18, 0); // the coming Sunday
    if (now < day) {
      const parts = [`${i.week.sessions} session${i.week.sessions === 1 ? "" : "s"}`, `${i.week.cards} cards`];
      if (i.week.practice > 0) parts.push(`${i.week.practice} practice exam${i.week.practice === 1 ? "" : "s"}`);
      notes.push({ id: ID_DIGEST, body: `Your week: ${parts.join(", ")}. Nice work.`, at: day });
    }
  }

  // Uploaded notes that never became cards.
  if (i.idleNote) notes.push({ id: ID_IDLE, body: `${i.idleNote.weekday}'s notes are still waiting. Turn them into cards?`, at: at(now, 1, 12, 0) });
  // A class that exists but has never been studied.
  if (i.breakIn) notes.push({ id: ID_BREAKIN, body: `${i.breakIn.title} is ready. Five cards to break it in?`, at: at(now, 1, 11, 0) });

  // Quiet evening review: same-day only, when today's goal is unfinished.
  if (i.checkedInToday && i.todayReviews < i.dailyGoal && now < at(now, 0, 19, 30)) {
    notes.push({ id: ID_QUIET, body: "Five quiet cards before bed?", at: at(now, 0, 20, 0) });
  }

  // Streak saver: scheduled after today's check-in for tomorrow evening. Opening the app
  // tomorrow cancels it, so it only ever fires when the streak is genuinely at risk.
  if (i.checkedInToday) {
    notes.push({ id: ID_STREAK, body: "Don't lose your streak! Come back to feed Lamby!", at: at(now, 1, 20, 30) });
  }

  // One day from a mystery box.
  if (i.checkedInToday && i.streak === 6) {
    notes.push({ id: ID_BOX, body: "One more day of feeding Lamby and your mystery box opens!", at: at(now, 1, 10, 0) });
  }

  // A seasonal food that just came into season.
  if (i.newFood) notes.push({ id: ID_FOOD, body: `New in Lamby's kitchen this week: ${i.newFood.label}.`, at: at(now, 1, 12, 0) });

  return notes;
}

const readFlags = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(FLAGS) ?? "{}") as Record<string, boolean>; } catch { return {}; } };
const writeFlags = (f: Record<string, boolean>) => { try { localStorage.setItem(FLAGS, JSON.stringify(f)); } catch { /* ignore */ } };

async function plugin() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return LocalNotifications;
}

type ExamRow = { id: string; title: string; exam_date: string | null; created_at: string };

/** Gather the on-device truth the planner needs. All reads are the user's own rows. */
export async function gatherSmartInput(now = new Date()): Promise<SmartInput | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;

  const [{ data: exams }, { data: reviews }, { data: events }, { data: attempts }, { data: materials }, { data: cards }, { data: profile }, dueDates] = await Promise.all([
    supabase.from("exams").select("id,title,exam_date,created_at").eq("is_sample", false).limit(50),
    supabase.from("review_state").select("exam_id,item_id,due_at,updated_at,reps,lapses,interval_days,ease").limit(5000),
    supabase.from("study_events").select("kind,exam_id,created_at").gte("created_at", new Date(now.getTime() - 8 * 86_400_000).toISOString()).limit(10000),
    supabase.from("exam_attempts").select("exam_id,results,created_at").eq("finished", true).gte("created_at", new Date(now.getTime() - 30 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(50),
    supabase.from("materials").select("exam_id,created_at").limit(200),
    supabase.from("cards").select("id,exam_id").limit(5000),
    supabase.from("profiles").select("settings").eq("id", u.user.id).maybeSingle(),
    planDueDates().catch(() => []),
  ]);

  const examList = (exams ?? []) as ExamRow[];
  const examTitle = new Map(examList.map((e) => [e.id, e.title]));
  const settings = (profile?.settings ?? {}) as { dailyGoal?: number; checkin?: CheckinState };
  const dailyGoal = Math.max(1, settings.dailyGoal ?? LEVELS[levelFor(u.user.user_metadata?.age)].dailyGoal);

  // An app open is itself today's check-in (any app action counts), and this refresh only
  // runs on an open. Counting it here avoids racing the separate check-in write: without
  // this, reopening could cancel tomorrow's streak saver and fail to reschedule it.
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const studyDays = new Set((reviews ?? []).map((r) => dayKey(new Date(r.updated_at))));
  const fedDays = new Set((settings.checkin?.days ?? []).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).map((k) => { const [y, m, d] = k.split("-").map(Number); return dayKey(new Date(y, m - 1, d)); }));
  const allDays = new Set([...studyDays, ...fedDays]);
  const checkedInToday = true; // we are here because the app is open
  let streak = 1;
  const sd = new Date(now);
  sd.setDate(sd.getDate() - 1);
  while (allDays.has(dayKey(sd))) { streak++; sd.setDate(sd.getDate() - 1); }

  // Cards on tomorrow morning's plate (the fire time), grouped by class. Classes with a due date follow
  // their lesson plan, so a closer date, a different kind of work or a new daily count changes the number.
  const horizon = at(now, 1, 9, 0);
  const planOf = new Map(dueDates.map((d) => [d.examId, d]));
  const cardsOf = new Map<string, { id: string }[]>();
  for (const c of cards ?? []) cardsOf.set(c.exam_id, [...(cardsOf.get(c.exam_id) ?? []), { id: c.id }]);
  const statesOf = new Map<string, Map<string, ReviewState>>();
  for (const r of reviews ?? []) {
    const m = statesOf.get(r.exam_id) ?? new Map<string, ReviewState>();
    m.set(r.item_id, r as ReviewState);
    statesOf.set(r.exam_id, m);
  }
  const dueByExam = new Map<string, number>();
  for (const id of new Set([...statesOf.keys(), ...planOf.keys()])) {
    const states = statesOf.get(id) ?? new Map<string, ReviewState>();
    const plan = planOf.get(id);
    const own = cardsOf.get(id);
    const lp = own?.length ? lessonPlan(own, states, { kind: plan?.kind ?? "exam", due_date: plan?.date ?? null }, dailyGoal, 0, horizon) : null;
    const n = lp ? (plan ? lp.today : lp.due) : [...states.values()].filter((r) => new Date(r.due_at) <= horizon).length;
    if (n > 0) dueByExam.set(id, n);
  }
  const dueTotal = [...dueByExam.values()].reduce((a, b) => a + b, 0);
  const dueTopClass = dueByExam.size === 1 ? examTitle.get([...dueByExam.keys()][0]) ?? null : null;

  const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
  const todays = (events ?? []).filter((e) => e.kind === "review" && new Date(e.created_at) >= startToday);
  const weekEvents = (events ?? []).filter((e) => e.kind === "review" && new Date(e.created_at) >= new Date(now.getTime() - 7 * 86_400_000));

  const nextExamRow = dueDates
    .filter((e) => new Date(`${e.date}T23:59:59`) >= now)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const lp = (attempts ?? [])[0] as { results: Record<string, boolean>; created_at: string } | undefined;
  const lastPractice = lp
    ? { pct: Math.round((Object.values(lp.results ?? {}).filter(Boolean).length / Math.max(1, Object.values(lp.results ?? {}).length)) * 100), finishedAt: new Date(lp.created_at) }
    : null;

  const cardsExams = new Set((cards ?? []).map((c) => c.exam_id));
  const flags = readFlags();
  const idleMat = (materials ?? [])
    .filter((m) => now.getTime() - new Date(m.created_at).getTime() > 24 * 3_600_000)
    .filter((m) => !cardsExams.has(m.exam_id))
    .filter((m) => !flags[`idle.${m.exam_id}`])
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];
  const idleNote = idleMat ? { weekday: WEEKDAYS[new Date(idleMat.created_at).getDay()], flag: `idle.${idleMat.exam_id}` } : null;

  const studiedExams = new Set((events ?? []).map((e) => e.exam_id));
  const breakInRow = examList
    .filter((e) => { const age = now.getTime() - new Date(e.created_at).getTime(); return age > 20 * 3_600_000 && age < 4 * 86_400_000; })
    .filter((e) => !studiedExams.has(e.id) && !(reviews ?? []).some((r) => r.exam_id === e.id))
    .filter((e) => !flags[`breakin.${e.id}`])[0];
  const breakIn = breakInRow ? { title: breakInRow.title, flag: `breakin.${breakInRow.id}` } : null;

  const month = now.getMonth();
  const prevMonth = (month + 11) % 12;
  const newFoodRow = ALL_FOODS.find((f) => f.months?.includes(month) && !f.months.includes(prevMonth) && !flags[`food.${f.id}.${now.getFullYear()}`]);
  const newFood = newFoodRow ? { label: newFoodRow.label, flag: `food.${newFoodRow.id}.${now.getFullYear()}` } : null;

  // Mark one-shot flags as soon as their notification is scheduled, never before.
  const input: SmartInput = {
    now,
    todayReviews: todays.length,
    dailyGoal,
    checkedInToday,
    streak,
    dueTotal,
    dueTopClass,
    dueShared: dueByExam.size > 1,
    nextExam: nextExamRow ? { title: nextExamRow.title, date: new Date(`${nextExamRow.date}T12:00:00`) } : null,
    lastPractice,
    week: {
      sessions: new Set(weekEvents.map((e) => dayKey(new Date(e.created_at)))).size,
      cards: weekEvents.length,
      practice: (attempts ?? []).filter((a) => new Date(a.created_at) >= new Date(now.getTime() - 7 * 86_400_000)).length,
    },
    idleNote,
    breakIn,
    newFood,
  };
  return input;
}

export async function refreshSmartReminders(remindersOn: boolean): Promise<void> {
  if (!isNative() || !remindersOn) return;
  try {
    const LN = await plugin();
    if ((await LN.checkPermissions()).display !== "granted") return;
    await LN.cancel({ notifications: SMART_IDS.map((id) => ({ id })) }).catch(() => undefined);
    const input = await gatherSmartInput();
    if (!input) return;
    const planned = planSmartReminders(input).filter((n) => n.at.getTime() > Date.now() + 60_000);
    if (planned.length) {
      await LN.schedule({ notifications: planned.map((n) => ({ id: n.id, title: T, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
    }
    const flags = readFlags();
    if (planned.some((n) => n.id === ID_IDLE) && input.idleNote) flags[input.idleNote.flag] = true;
    if (planned.some((n) => n.id === ID_BREAKIN) && input.breakIn) flags[input.breakIn.flag] = true;
    if (planned.some((n) => n.id === ID_FOOD) && input.newFood) flags[input.newFood.flag] = true;
    writeFlags(flags);
  } catch { /* older app without the plugin: stay quiet */ }
}

/** How many reminders are currently scheduled on this phone (static + state-aware + exam). */
export async function pendingReminderCount(): Promise<number | null> {
  if (!isNative()) return null;
  try {
    const LN = await plugin();
    return (await LN.getPending()).notifications.length;
  } catch {
    return null;
  }
}

/** One-off delivery test: fires in about a minute so the phone can be locked first. */
export async function scheduleTestReminder(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const LN = await plugin();
    if ((await LN.checkPermissions()).display !== "granted") return false;
    await LN.cancel({ notifications: [{ id: TEST_ID }] }).catch(() => undefined);
    await LN.schedule({ notifications: [{ id: TEST_ID, title: T, body: "Lamby test: notifications are working!", schedule: { at: new Date(Date.now() + 65_000), allowWhileIdle: true } }] });
    return true;
  } catch {
    return false;
  }
}
