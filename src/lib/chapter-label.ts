/** The chapter a section belongs to: "The Flow of Food · Cooking" is part of "The Flow of Food". */
export const chapterName = (title: string) => (title.split("·")[0] ?? title).replace(/\s*\(continued\)\s*$/i, "").trim() || title.trim();

/** One menu entry per chapter, in order, holding every section that belongs to it. */
export function chapterGroups(sections: { id: string; title: string }[]) {
  const groups = new Map<string, { name: string; ids: Set<string> }>();
  for (const s of sections) {
    const name = chapterName(s.title);
    const key = name.toLowerCase();
    const g = groups.get(key) ?? { name, ids: new Set<string>() };
    g.ids.add(s.id);
    groups.set(key, g);
  }
  return [...groups.values()];
}
