/** Study level from the age given in onboarding. It sets the starting daily goal, chunk size and review quests. */
export type Level = "middle" | "high" | "college";

type LevelPlan = { dailyGoal: number; goalOptions: number[]; chunkSize: number; reviews: [number, number] };

export const LEVELS: Record<Level, LevelPlan> = {
  middle: { dailyGoal: 10, goalOptions: [5, 10, 20], chunkSize: 3, reviews: [5, 20] },
  high: { dailyGoal: 15, goalOptions: [10, 15, 30], chunkSize: 4, reviews: [10, 35] },
  college: { dailyGoal: 20, goalOptions: [10, 20, 40], chunkSize: 5, reviews: [10, 50] },
};

/** 13 and under: middle school. 14 to 17: high school. 18 and up, or no age on file: college. */
export function levelFor(age: unknown): Level {
  const n = Number(age);
  if (!Number.isFinite(n) || n < 5) return "college";
  if (n <= 13) return "middle";
  return n <= 17 ? "high" : "college";
}
