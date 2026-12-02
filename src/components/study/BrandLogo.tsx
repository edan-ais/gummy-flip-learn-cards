import lamby from "@/assets/professor-lamby.png.asset.json";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <img src={lamby.url} alt="Professor Lamby, the StudyLamb mascot" width={768} height={768} className={compact ? "lamby-logo lamby-logo-compact" : "lamby-logo"} />;
}

export function StudySplash() {
  return (
    <div className="study-splash lamby-splash" role="status" aria-label="Loading StudyLamb">
      <div className="lamby-splash-stage" aria-hidden>
        <i className="sparkle s1" /><i className="sparkle s2" /><i className="sparkle s3" />
        <BrandLogo />
        <span className="lamby-splash-shadow" />
      </div>
      <h1 className="page-title">StudyLamb</h1>
      <p className="lamby-splash-sub">Lamby is getting your desk ready<span className="dots" aria-hidden><i>.</i><i>.</i><i>.</i></span></p>
    </div>
  );
}
