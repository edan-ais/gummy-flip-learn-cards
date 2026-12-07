import { Layers, Headphones, Pencil } from "lucide-react";
import lamby from "@/assets/professor-lamby.png.asset.json";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <img src={lamby.url} alt="Professor Lamby, the StudyLamb mascot" width={768} height={768} className={compact ? "lamby-logo lamby-logo-compact" : "lamby-logo"} />;
}

const THOUGHTS = [Layers, Headphones, Pencil];

/** Loading screen: the standing thinking Lamby from the launch screen, study ideas cycling in its thought bubble. No text. */
export function StudySplash() {
  return (
    <div className="study-splash lamby-think-splash" role="status" aria-label="Loading StudyLamb">
      <div className="think-stage">
        <img src="/lamby/standing-think.png" alt="" className="think-head" draggable={false} />
        <div className="think-bubble" aria-hidden>
          {THOUGHTS.map((Icon, i) => (
            <span key={i} style={{ animationDelay: `${i * 1.8}s` }}>
              <Icon size={28} className="text-primary" aria-hidden />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
