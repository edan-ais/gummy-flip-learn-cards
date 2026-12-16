import { createFileRoute, Link } from "@tanstack/react-router";
import { LambyClip, MARKETING_CSS, MktFooter, MktNav, StoreBadges } from "@/components/web/Marketing";

export const Route = createFileRoute("/download")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Get the StudyLamb app · Google Play now, iPhone coming soon" },
      { name: "description", content: "Download StudyLamb on Google Play today. The iPhone app is coming soon, and you can study in your browser right now." },
      { property: "og:title", content: "Get the StudyLamb app" },
      { property: "og:description", content: "On Google Play now. iPhone coming soon. Or study in your browser today." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    styles: [{ children: MARKETING_CSS }],
  }),
  component: Download,
});

function Download() {
  return (
    <div className="web-landing">
      <MktNav />
      <main id="main-content">
        <div className="wl-wrap">
          <section className="wl-any" style={{ borderTop: 0 }}>
            <LambyClip name="wave" label="Professor Lamby waving hello" controls eager />
            <h1 style={{ marginTop: 28 }}>Study anytime, anywhere</h1>
            <p>StudyLamb is on Google Play now. The iPhone app is coming soon.</p>
            <p>Built by childhood educators and therapists. Especially helpful for students with ADHD and dyslexia.</p>
            <StoreBadges />
            <p style={{ margin: "32px auto 16px" }}>On an iPhone or a laptop? Use StudyLamb in your browser today.</p>
            <div className="wl-cta" style={{ margin: "0 auto" }}>
              <Link to="/onboarding" className="wl-btn primary">Start on the web</Link>
            </div>
          </section>
          <ol className="wl-steps" aria-label="How to start">
            <li><b>1</b><h3>Get the app</h3><p>Install StudyLamb from Google Play, or open it in your browser.</p></li>
            <li><b>2</b><h3>Add your notes</h3><p>Upload a chapter, snap a photo or paste your notes.</p></li>
            <li><b>3</b><h3>Start studying</h3><p>Flip cards, listen to a podcast or try a practice exam.</p></li>
          </ol>
        </div>
      </main>
      <MktFooter />
    </div>
  );
}
