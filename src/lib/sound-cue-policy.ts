export const SOUND_CUES = ["opener", "correct", "combo-small", "combo-big", "streak", "quest"] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

export function answerCue(previous: number, correct: boolean): { run: number; cue: SoundCue | null } {
  if (!correct) return { run: 0, cue: null };
  const run = previous + 1;
  return { run, cue: run === 5 ? "combo-small" : run === 10 ? "combo-big" : "correct" };
}

export function shouldOfferOpener(pathname: string) {
  return /^\/(?:auth(?:\/|$)|onboarding(?:\/|$)|courses(?:\/|$)|exam\/|practice(?:\/|$)|quest(?:\/|$)|streak(?:\/|$)|settings(?:\/|$)|profile(?:\/|$)|subscription(?:\/|$)|leaderboard(?:\/|$))/.test(pathname);
}
