import type { QueryClient } from "@tanstack/react-query";
import { getFriends, getRanks } from "@/lib/friends.functions";
import { getQuests } from "@/lib/quests.functions";
import { walletQuery } from "@/lib/gems-client";
import { fetchMyProfile } from "@/lib/profile";
import { ALL_FOODS } from "@/lib/foods";
import { CLASS_ART } from "@/lib/class-art";
import { coursesQuery, pickContinueExam } from "@/lib/courses";
import { examQuery } from "@/lib/exam-data";

const IMAGES = [
  "/lamby/avatar.webp", "/lamby/present.webp", "/lamby/professor-512.webp", "/lamby/standing-think.webp",
  ...["happy", "party", "idle", "munch", "eat-yum", "eat", "eat-open", "eat-chew"].map((f) => `/lamby/stickers-sm/${f}.webp`),
  ...["wave", "eat", "think", "cheer", "celebrating", "read", "thumbsup", "idle"].map((f) => `/lamby/${f}.jpg`),
];

const kept: HTMLImageElement[] = [];
/** Decode every image the app shows up front so nothing pops in when a screen opens. */
export function warmImages(extra: (string | null | undefined)[] = []) {
  for (const src of [...IMAGES, ...CLASS_ART, ...ALL_FOODS.map((f) => f.src), ...extra]) {
    if (!src || src.startsWith("data:")) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img.decode?.().catch(() => undefined);
    kept.push(img);
  }
}

/** The exam the Classes screen features, so its bundle is ready before the tap. */
export async function warmContinueExam(qc: QueryClient, uid: string) {
  try {
    const data = await qc.ensureQueryData(coursesQuery);
    let last: string | null = null;
    try { last = localStorage.getItem(`studylamb.continue.${uid}`); } catch { /* Storage can be disabled. */ }
    const pick = pickContinueExam(data, last);
    if (pick) await qc.prefetchQuery(examQuery(pick.exam.id));
  } catch { /* Warming is best-effort. */ }
}

/** At sign-in: fetch the data every main screen needs, so tab switches show everything at once. */
export function warmData(qc: QueryClient, uid: string) {
  qc.setQueryData(["uid"], uid);
  const run = (key: unknown[], fn: () => Promise<unknown>) => void qc.prefetchQuery({ queryKey: key, queryFn: fn }).catch(() => undefined);
  void qc.prefetchQuery(walletQuery).catch(() => undefined);
  run(["my-profile"], fetchMyProfile);
  run(["quests"], () => getQuests());
  run(["friends"], () => getFriends({ data: { tz: new Date().getTimezoneOffset() } }));
  run(["ranks"], () => getRanks());
  void qc.prefetchQuery(coursesQuery).catch(() => undefined);
  void warmContinueExam(qc, uid);
}
