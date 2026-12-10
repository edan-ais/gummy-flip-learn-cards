
export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <img src="/lamby/professor-512.webp" alt="Professor Lamby, the StudyLamb mascot" width={512} height={512} className={compact ? "lamby-logo lamby-logo-compact" : "lamby-logo"} />;
}

/** Loading screen: the standing thinking Lamby from the launch screen, an empty thought bubble. No text, no icons. */
export function StudySplash() {
  return (
    <div className="study-splash lamby-think-splash" role="status" aria-label="Loading StudyLamb">
      <div className="think-stage">
        <img src="/lamby/standing-think.webp" alt="" className="think-head" draggable={false} />
        <div className="think-bubble" aria-hidden>
        </div>
      </div>
    </div>
  );
}
