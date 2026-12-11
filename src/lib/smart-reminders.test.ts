import { describe, expect, it } from "vitest";
import { planSmartReminders, type SmartInput } from "./smart-reminders";

const base: SmartInput = {
  now: new Date("2026-12-11T10:00:00"), // Friday morning
  todayReviews: 0,
  dailyGoal: 20,
  checkedInToday: true,
  streak: 3,
  dueTotal: 0,
  dueTopClass: null,
  dueShared: false,
  nextExam: null,
  lastPractice: null,
  week: { sessions: 0, cards: 0, practice: 0 },
  idleNote: null,
  breakIn: null,
  newFood: null,
};
const at = (notes: ReturnType<typeof planSmartReminders>, id: number) => notes.find((n) => n.id === id);
const clock = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

describe("state-aware reminders", () => {
  it("cards due names the class when every due card belongs to it", () => {
    const n = at(planSmartReminders({ ...base, dueTotal: 12, dueTopClass: "Psychology" }), 7200);
    expect(n?.body).toBe("12 Psychology cards are due today. A quick review keeps them fresh.");
    expect(clock(n!.at)).toBe("9:00");
  });
  it("cards due generalizes across classes", () => {
    const n = at(planSmartReminders({ ...base, dueTotal: 12, dueShared: true }), 7200);
    expect(n?.body).toBe("12 cards are due today across your classes. A quick review keeps them fresh.");
  });
  it("exam pacing fires same-day only when part-done", () => {
    const n = at(planSmartReminders({ ...base, todayReviews: 10, nextExam: { title: "Psychology Exam 2", date: new Date("2026-12-18T12:00:00") } }), 7201);
    expect(n?.body).toBe("10 of 20 cards done. 10 more keeps you on pace for Friday's Psychology Exam 2.");
    expect(n!.at.getDate()).toBe(base.now.getDate());
  });
  it("exam pacing stays quiet when the goal is met or nothing is started", () => {
    const exam = { title: "Psychology Exam 2", date: new Date("2026-12-18T12:00:00") };
    expect(at(planSmartReminders({ ...base, todayReviews: 20, nextExam: exam }), 7201)).toBeUndefined();
    expect(at(planSmartReminders({ ...base, todayReviews: 0, nextExam: exam }), 7201)).toBeUndefined();
  });
  it("practice retake waits a day and a half", () => {
    const old = { pct: 62, finishedAt: new Date("2026-12-09T10:00:00") };
    const fresh = { pct: 62, finishedAt: new Date("2026-12-11T06:00:00") };
    expect(at(planSmartReminders({ ...base, lastPractice: old }), 7202)?.body).toBe("Last practice exam: 62%. One more round moves the number.");
    expect(at(planSmartReminders({ ...base, lastPractice: fresh }), 7202)).toBeUndefined();
  });
  it("weekly digest only schedules near Sunday and needs a real week", () => {
    const sat = { ...base, now: new Date("2026-12-12T10:00:00"), week: { sessions: 4, cards: 86, practice: 1 } };
    const n = at(planSmartReminders(sat), 7203);
    expect(n?.body).toBe("Your week: 4 sessions, 86 cards, 1 practice exam. Nice work.");
    expect(n!.at.getDay()).toBe(0);
    expect(at(planSmartReminders({ ...base, now: new Date("2026-12-09T10:00:00"), week: sat.week }), 7203)).toBeUndefined(); // Wednesday
    expect(at(planSmartReminders({ ...sat, week: { sessions: 0, cards: 0, practice: 0 } }), 7203)).toBeUndefined();
  });
  it("idle notes and break-in use their own copy", () => {
    expect(at(planSmartReminders({ ...base, idleNote: { weekday: "Tuesday", flag: "idle.1" } }), 7204)?.body).toBe("Tuesday's notes are still waiting. Turn them into cards?");
    expect(at(planSmartReminders({ ...base, breakIn: { title: "Psychology", flag: "breakin.1" } }), 7205)?.body).toBe("Psychology is ready. Five cards to break it in?");
  });
  it("quiet evening fires same-day before 19:30 only", () => {
    expect(at(planSmartReminders({ ...base }), 7206)?.body).toBe("Five quiet cards before bed?");
    const late = { ...base, now: new Date("2026-12-11T20:00:00") };
    expect(at(planSmartReminders(late), 7206)).toBeUndefined();
  });
  it("streak saver is Edan's line, scheduled after a check-in for the next evening", () => {
    const n = at(planSmartReminders({ ...base }), 7207);
    expect(n?.body).toBe("Don't lose your streak! Come back to feed Lamby!");
    expect(n!.at.getDate()).toBe(base.now.getDate() + 1);
    expect(at(planSmartReminders({ ...base, checkedInToday: false }), 7207)).toBeUndefined();
  });
  it("mystery box eve needs exactly a 6-day streak", () => {
    expect(at(planSmartReminders({ ...base, streak: 6 }), 7208)?.body).toBe("One more day of feeding Lamby and your mystery box opens!");
    expect(at(planSmartReminders({ ...base, streak: 5 }), 7208)).toBeUndefined();
  });
  it("a new seasonal food announces itself once", () => {
    expect(at(planSmartReminders({ ...base, newFood: { label: "Pumpkin pie", flag: "food.pie.2026" } }), 7209)?.body).toBe("New in Lamby's kitchen this week: Pumpkin pie.");
  });
});
