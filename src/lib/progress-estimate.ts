/** Rough time estimates for AI work, so progress bars can show % and time left. */
export function studySetSeconds(fileBytes: number[], chars = 0) {
  const mb = fileBytes.reduce((a, b) => a + b, 0) / (1024 * 1024);
  return Math.round(25 + fileBytes.length * 6 + mb * 12 + (chars / 10_000) * 4);
}
export const EPISODE_SECONDS = 50;
export const syllabusSeconds = (bytes: number) => Math.round(20 + (bytes / (1024 * 1024)) * 10);

/** Fraction done (0..0.99). Moves steadily to 95% at the estimate, then creeps toward 99%. */
export function estimatedFraction(elapsedSec: number, estSec: number, floor = 0) {
  const t = estSec > 0 ? elapsedSec / estSec : 1;
  const f = t < 1 ? 0.95 * t : 0.95 + 0.04 * (1 - Math.exp(-(t - 1) * 2));
  return Math.min(0.99, Math.max(floor, f));
}

export function formatRemaining(elapsedSec: number, estSec: number) {
  const left = Math.ceil(estSec - elapsedSec);
  if (left <= 3) return "Almost done…";
  if (left < 60) return `About ${left} sec left`;
  return `About ${Math.round(left / 60)} min left`;
}
