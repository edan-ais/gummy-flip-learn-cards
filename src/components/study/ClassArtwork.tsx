import science from "@/assets/class-science.webp.asset.json";
import math from "@/assets/class-math.webp.asset.json";
import reading from "@/assets/class-reading.webp.asset.json";
import space from "@/assets/class-space.webp.asset.json";
import arts from "@/assets/class-arts.webp.asset.json";
import general from "@/assets/class-general.webp.asset.json";
import { BrandLogo } from "./BrandLogo";

export function ClassArtwork({ title, sample = false }: { title: string; sample?: boolean }) {
  if (sample) return <BrandLogo />;
  const image = /astro|space|physic/i.test(title) ? space
    : /math|stat|algebra|calcul/i.test(title) ? math
    : /english|read|liter|history|script/i.test(title) ? reading
    : /art|design|music/i.test(title) ? arts
    : /science|bio|chem|geo/i.test(title) ? science : general;
  return <img src={image.url} alt="" width={360} height={360} draggable={false} />;
}