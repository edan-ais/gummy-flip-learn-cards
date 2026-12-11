import { BrandLogo } from "./BrandLogo";
import { classArtFor } from "@/lib/class-art";

export function ClassArtwork({ title, sample = false }: { title: string; sample?: boolean }) {
  if (sample) return <BrandLogo />;
  return <img src={classArtFor(title)} alt="" width={360} height={360} draggable={false} />;
}
