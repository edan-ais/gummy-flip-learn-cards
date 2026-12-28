import { LEVELS, type Level } from "./levels";

/** Starter quests: one-time goals with a small BrainBucks prize. Progress is counted on the server from real activity. */
export type QuestId =
  | "class" | "set" | "notes" | "reviews10" | "reviews50" | "podcast" | "exam" | "note" | "streak3" | "streak7";

export const QUEST_PRIZE = 2;

export const QUESTS: { id: QuestId; name: string; goal: number }[] = [
  { id: "class", name: "Add a class", goal: 1 },
  { id: "set", name: "Make a study set", goal: 1 },
  { id: "notes", name: "Add your notes", goal: 1 },
  { id: "reviews10", name: "Review 10 cards", goal: 10 },
  { id: "podcast", name: "Make a podcast", goal: 1 },
  { id: "note", name: "Write a personal note", goal: 1 },
  { id: "exam", name: "Finish a practice exam", goal: 1 },
  { id: "reviews50", name: "Review 50 cards", goal: 50 },
  { id: "streak3", name: "Study 3 days in a row", goal: 3 },
  { id: "streak7", name: "Study 7 days in a row", goal: 7 },
];

/** The same quests with the review targets set for the student's level. */
export function questsFor(level: Level) {
  const [first, second] = LEVELS[level].reviews;
  return QUESTS.map((q) => {
    const goal = q.id === "reviews10" ? first : q.id === "reviews50" ? second : null;
    return goal === null ? q : { ...q, goal, name: `Review ${goal} cards` };
  });
}
