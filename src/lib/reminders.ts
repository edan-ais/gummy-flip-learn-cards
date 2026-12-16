// Friendly reminders. iPhone/Android app: real notification permission prompt, then a set of local notifications.
// Browser: falls back to the web Notification prompt (no scheduling).
// Every entry point returns a visible status and never throws, so a tap always says what happened.
type Cap = { isNativePlatform?: () => boolean };
const FLAG = "studylamb.reminders";
const ASKED = "studylamb.reminders.asked";
const isNative = () => Boolean((window as unknown as { Capacitor?: Cap }).Capacitor?.isNativePlatform?.());

/** True only inside the installed iPhone/Android app (not the website). */
export const isNativeApp = isNative;

/** Where reminders stand: "on", "off" (never asked or said no), "denied" (blocked by the phone), "unavailable" (app too old or web). */
export type ReminderStatus = "on" | "off" | "denied" | "unavailable";

type Note = { id: number; title: string; body: string; on: { hour: number; minute: number; weekday?: number } };
const T = "StudyLamb";
/** Weekday: 1 = Sunday ... 7 = Saturday. Calm, short, never guilt. */
const WEEKLY: Note[] = [
  { id: 7010, title: T, body: "Good morning! Lamby saved you a snack.", on: { hour: 8, minute: 30 } },
  { id: 7011, title: T, body: "Quick lunch break review? Just a few cards.", on: { hour: 12, minute: 30, weekday: 2 } },
  { id: 7012, title: T, body: "Your daily quest is waiting on My Plan.", on: { hour: 16, minute: 0 } },
  { id: 7013, title: T, body: "Keep your streak going. A few cards is enough.", on: { hour: 20, minute: 30 } },
  { id: 7014, title: T, body: "Midweek check: how are your ranks looking?", on: { hour: 18, minute: 30, weekday: 4 } },
  { id: 7015, title: T, body: "Study with a friend today and keep each other going.", on: { hour: 17, minute: 30, weekday: 6 } },
  { id: 7016, title: T, body: "Weekend win: review one set and rest easy.", on: { hour: 10, minute: 30, weekday: 7 } },
  { id: 7017, title: T, body: "New week! Set a goal and start a fresh streak.", on: { hour: 9, minute: 0, weekday: 2 } },
  { id: 7018, title: T, body: "Invite a friend and earn 10 BrainBucks.", on: { hour: 18, minute: 0, weekday: 1 } },
];

/** A phone call that never answers must not leave the Yes button stuck: give up after a few seconds. */
function within<T>(work: Promise<T>, ms = 6000): Promise<T> {
  return Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
}

async function plugin() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return LocalNotifications;
}

export type DueDate = { title: string; date: string; kind?: "test" | "exam" | "homework" };

const COUNTDOWN: Record<NonNullable<DueDate["kind"]>, [number, (t: string) => string][]> = {
  exam: [
    [7, (t) => `${t} is in a week. A little each day gets you there.`],
    [3, (t) => `${t} is in 3 days. Time to focus on what isn't known yet.`],
    [1, (t) => `${t} is tomorrow. One last look, then a good night's sleep.`],
    [0, (t) => `Today is ${t}. You put in the work. Take a deep breath, you've got this!`],
  ],
  test: [
    [3, (t) => `${t} is in 3 days. A short review today keeps it easy.`],
    [1, (t) => `${t} is tomorrow. One last look, then a good night's sleep.`],
    [0, (t) => `Today is ${t}. You practiced for this. Take a deep breath, you've got this!`],
  ],
  homework: [
    [1, (t) => `${t} is due tomorrow. One short session finishes it.`],
    [0, (t) => `${t} is due today. You're almost there. Nice work sticking with it!`],
  ],
};

/** Every countdown reminder for the student's due dates, soonest first. The last one for each lands on the due date itself. */
export function dueDateNotes(exams: DueDate[], now = new Date()): { body: string; at: Date }[] {
  const notes: { body: string; at: Date }[] = [];
  for (const ex of exams) {
    const morning = new Date(`${ex.date}T${ex.kind === "homework" ? "15:30" : "07:30"}:00`);
    if (Number.isNaN(morning.getTime())) continue;
    for (const [before, line] of COUNTDOWN[ex.kind ?? "exam"]) {
      // Earlier nudges come mid-morning; the day itself starts early (homework after school).
      const at = before === 0 ? morning : new Date(new Date(`${ex.date}T09:00:00`).getTime() - before * 86_400_000);
      if (at.getTime() > now.getTime() + 60_000) notes.push({ body: line(ex.title), at });
    }
  }
  return notes.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export async function scheduleReminders(minutes = 15, exams: DueDate[] = []) {
  const LN = await plugin();
  const old = [...WEEKLY.map((n) => n.id), 7001, ...Array.from({ length: 40 }, (_, i) => 7100 + i)];
  await LN.cancel({ notifications: old.map((id) => ({ id })) }).catch(() => undefined);
  const notifications: Parameters<typeof LN.schedule>[0]["notifications"] = [
    { id: 7001, title: T, body: `Time for today's ${minutes} minutes!`, schedule: { on: { hour: 18, minute: 0 }, allowWhileIdle: true } },
    ...WEEKLY.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { on: n.on, allowWhileIdle: true } })),
  ];
  // Due-date countdown, worded for the kind of work, ending with encouragement on the day itself.
  dueDateNotes(exams).slice(0, 40).forEach((n, k) => notifications.push({ id: 7100 + k, title: T, body: n.body, schedule: { at: n.at, allowWhileIdle: true } }));
  await LN.schedule({ notifications });
}

export const remindersOn = () => { try { return localStorage.getItem(FLAG) === "on"; } catch { return false; } };

/** Whether we already asked once (onboarding pop-up or the one-time pop-up for existing members). */
export const remindersAsked = () => { try { return localStorage.getItem(ASKED) === "yes"; } catch { return true; } };
export const markRemindersAsked = () => { try { localStorage.setItem(ASKED, "yes"); } catch { /* ignore */ } };

/** Current truth about reminders, safe to call anywhere. Never throws. */
export async function reminderStatus(): Promise<ReminderStatus> {
  if (isNative()) {
    try {
      const LN = await within(plugin());
      const st = await within(LN.checkPermissions());
      if (st.display === "denied") return "denied";
      return st.display === "granted" && remindersOn() ? "on" : "off";
    } catch {
      return "unavailable"; // installed app predates the reminders plugin
    }
  }
  if (!("Notification" in window)) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && remindersOn() ? "on" : "off";
}

/**
 * Ask for permission and schedule reminders. Always resolves to the visible outcome;
 * it never throws, so callers can show exactly what happened.
 */
export async function askForReminders(minutes: number): Promise<ReminderStatus> {
  if (isNative()) {
    let LN: Awaited<ReturnType<typeof plugin>>;
    try {
      LN = await within(plugin());
    } catch {
      return "unavailable";
    }
    let st: Awaited<ReturnType<typeof LN.checkPermissions>>;
    try {
      st = await within(LN.checkPermissions());
    } catch {
      return "unavailable";
    }
    if (st.display === "denied") return "denied";
    if (st.display === "prompt" || st.display === "prompt-with-rationale") {
      try {
        st = await LN.requestPermissions();
      } catch {
        return "unavailable";
      }
    }
    if (st.display !== "granted") return "denied";
    try {
      await within(scheduleReminders(minutes), 10000);
    } catch {
      return "unavailable";
    }
    try { localStorage.setItem(FLAG, "on"); } catch { /* ignore */ }
    return "on";
  }
  if (!("Notification" in window)) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (p === "granted") {
    try { localStorage.setItem(FLAG, "on"); } catch { /* ignore */ }
    return "on";
  }
  return "denied";
}

export async function stopReminders() {
  try { localStorage.setItem(FLAG, "off"); } catch { /* ignore */ }
  if (!isNative()) return;
  try {
    const LN = await plugin();
    const pending = await LN.getPending();
    if (pending.notifications.length) await LN.cancel({ notifications: pending.notifications });
  } catch { /* older app without the plugin: nothing to cancel */ }
}

/** On app start: if reminders are on, refresh the schedule (keeps exam countdowns current). */
export async function refreshReminders(exams: DueDate[]) {
  if (!isNative() || !remindersOn()) return;
  try {
    const LN = await plugin();
    if ((await LN.checkPermissions()).display !== "granted") return;
    await scheduleReminders(15, exams);
  } catch { /* older app without the plugin: stay quiet */ }
}
