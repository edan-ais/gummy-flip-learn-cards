import space from "@/assets/class-space.webp.asset.json";
import general from "@/assets/class-general.webp.asset.json";
import { BrandLogo } from "./BrandLogo";

const LAMBY = {
  math: "/lamby/classes/math.webp",
  reading: "/lamby/classes/reading.webp",
  science: "/lamby/classes/science.webp",
  music: "/lamby/classes/music.webp",
  art: "/lamby/classes/art.webp",
  languages: "/lamby/classes/languages.webp",
} as const;

export function ClassArtwork({ title, sample = false }: { title: string; sample?: boolean }) {
  if (sample) return <BrandLogo />;
  const image = /astro|space|physic/i.test(title) ? space.url
    : /math|stat|algebra|calcul/i.test(title) ? LAMBY.math
    : /english|read|liter|history|script/i.test(title) ? LAMBY.reading
    : /music|band|orchestra|choir/i.test(title) ? LAMBY.music
    : /art|design|paint|draw/i.test(title) ? LAMBY.art
    : /spanish|french|german|italian|chinese|japanese|korean|latin|portuguese|language/i.test(title) ? LAMBY.languages
    : /science|bio|chem|geo/i.test(title) ? LAMBY.science : general.url;
  return <img src={image} alt="" width={360} height={360} draggable={false} />;
}
