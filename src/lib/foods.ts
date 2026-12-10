/** Feed Lamby foods are data-driven: every PNG in src/assets/foods is a food. See the README there. */
const files = import.meta.glob("/src/assets/foods/*.{png,webp}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export type Food = { id: string; label: string; src: string; months?: number[] };

const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SEASONS: Record<string, number[]> = { spring: [2, 3, 4], summer: [5, 6, 7], fall: [8, 9, 10], autumn: [8, 9, 10], winter: [11, 0, 1] };

/** "fall", "oct", or a wrapping range like "dec-jan" -> month numbers 0-11. */
export function parseSeason(tag: string): number[] | undefined {
  const t = tag.toLowerCase();
  if (SEASONS[t]) return SEASONS[t];
  const [a, b = a] = t.split("-");
  const i = MON.indexOf(a.slice(0, 3)), j = MON.indexOf(b.slice(0, 3));
  if (i < 0 || j < 0) return undefined;
  const out: number[] = [];
  for (let m = i; ; m = (m + 1) % 12) { out.push(m); if (m === j) break; }
  return out;
}

export function parseFood(path: string, src: string): Food {
  const base = path.split("/").pop()!.replace(/\.(png|webp)$/i, "");
  const [name, tag] = base.split("@");
  const label = name.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return { id: name, label, src, months: tag ? parseSeason(tag) : undefined };
}

export const ALL_FOODS: Food[] = Object.entries(files).map(([p, s]) => parseFood(p, s)).sort((a, b) => a.id.localeCompare(b.id));

function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: T[], r: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Today's foods: seeded by the local day (stable all day). In-season foods are in the mix, and one is guaranteed when any exist. */
export function pickFoods(dayKey: string, foods: Food[] = ALL_FOODS, count = 3): Food[] {
  const month = Number(dayKey.slice(5, 7)) - 1;
  const ok = foods.filter((f) => !f.months || f.months.includes(month));
  const r = rng(dayKey);
  const seasonal = shuffle(ok.filter((f) => f.months), r);
  const plain = shuffle(ok.filter((f) => !f.months), r);
  const out = seasonal.slice(0, 1);
  for (const f of shuffle([...seasonal.slice(1), ...plain], r)) if (out.length < count) out.push(f);
  return shuffle(out, r);
}
