import { beforeEach, describe, expect, it, vi } from "vitest";

const state = { display: "granted" as string, throwOnCheck: false, scheduled: 0 };
vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    checkPermissions: async () => {
      if (state.throwOnCheck) throw new Error("plugin not implemented");
      return { display: state.display };
    },
    requestPermissions: async () => ({ display: state.display }),
    schedule: async () => { state.scheduled += 1; },
    cancel: async () => undefined,
    getPending: async () => ({ notifications: [] }),
  },
}));

import { askForReminders, reminderStatus, remindersOn } from "./reminders";

const setNative = (on: boolean) => {
  const w = window as unknown as { Capacitor?: { isNativePlatform: () => boolean } };
  if (on) w.Capacitor = { isNativePlatform: () => true };
  else delete w.Capacitor;
};

describe("reminders", () => {
  beforeEach(() => {
    localStorage.clear();
    state.display = "granted";
    state.throwOnCheck = false;
    state.scheduled = 0;
  });

  it("granted permission schedules reminders and reports on", async () => {
    setNative(true);
    expect(await askForReminders(15)).toBe("on");
    expect(state.scheduled).toBe(1);
    expect(remindersOn()).toBe(true);
    expect(await reminderStatus()).toBe("on");
  });

  it("a phone that already said no reports denied and never throws", async () => {
    setNative(true);
    state.display = "denied";
    expect(await askForReminders(15)).toBe("denied");
    expect(state.scheduled).toBe(0);
    expect(remindersOn()).toBe(false);
    expect(await reminderStatus()).toBe("denied");
  });

  it("an app without the plugin reports unavailable instead of a dead button", async () => {
    setNative(true);
    state.throwOnCheck = true;
    expect(await askForReminders(15)).toBe("unavailable");
    expect(await reminderStatus()).toBe("unavailable");
  });

  it("permission granted but reminders turned off reads as off", async () => {
    setNative(true);
    expect(await reminderStatus()).toBe("off");
  });

  it("the website reports off when notifications are possible and unavailable when not", async () => {
    setNative(false);
    const w = window as unknown as { Notification?: unknown };
    const saved = w.Notification;
    w.Notification = { permission: "default", requestPermission: async () => "default" };
    expect(await reminderStatus()).toBe("off");
    delete w.Notification;
    expect(await reminderStatus()).toBe("unavailable");
    w.Notification = saved;
  });
});

import { dueDateNotes } from "./reminders";
describe("due date reminders", () => {
  const now = new Date("2026-12-10T10:00:00");
  it("an exam counts down and ends with encouragement on the due date", () => {
    const notes = dueDateNotes([{ title: "Biology final", date: "2026-12-18", kind: "exam" }], now);
    expect(notes).toHaveLength(4);
    const last = notes.at(-1)!;
    expect(last.at.getDate()).toBe(18);
    expect(last.body).toBe("Today is Biology final. You put in the work. Take a deep breath, you've got this!");
  });
  it("homework gets a shorter countdown than an exam", () => {
    const notes = dueDateNotes([{ title: "Math worksheet", date: "2026-12-18", kind: "homework" }], now);
    expect(notes.map((n) => n.at.getDate())).toEqual([17, 18]);
    expect(notes.at(-1)!.body).toContain("is due today");
  });
  it("moving the due date moves every reminder with it", () => {
    const notes = dueDateNotes([{ title: "Quiz", date: "2026-12-12", kind: "test" }], now);
    expect(notes.map((n) => n.at.getDate())).toEqual([11, 12]);
  });
});
