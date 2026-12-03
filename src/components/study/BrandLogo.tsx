import lamby from "@/assets/professor-lamby.png.asset.json";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <img src={lamby.url} alt="Professor Lamby, the StudyLamb mascot" width={768} height={768} className={compact ? "lamby-logo lamby-logo-compact" : "lamby-logo"} />;
}

const THOUGHTS = ["🃏", "🎧", "✏️"];

/** Loading screen: Lamby's head thinking, with a thought-bubble animation. No text. */
export function StudySplash() {
  return (
    <div className="study-splash lamby-think-splash" role="status" aria-label="Loading StudyLamb">
      <div className="think-stage">
        <img src="/lamby/head-think.png" alt="" className="think-head" draggable={false} />
        <div className="think-trail" aria-hidden>
          <i className="t1" />
          <i className="t2" />
        </div>
        <div className="think-bubble" aria-hidden>
          {THOUGHTS.map((t, i) => (
            <span key={t} style={{ animationDelay: `${i * 1.8}s` }}>
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
