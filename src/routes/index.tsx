import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { BrandLogo, StudySplash } from "@/components/study/BrandLogo";
import { supabase } from "@/integrations/supabase/client";
import { warmAllLambyClips } from "@/lib/lamby-clips";

// The installed iPhone and Android apps keep the short welcome screen. A browser gets a small front-facing page first.
// The native check runs in the head so the right one shows from the first paint (no flash, no hydration mismatch).
const LANDING_CSS = `
html:not(.is-native) .native-welcome{display:none!important}
html:not(.is-native) body{overflow-x:hidden}
html.is-native .web-landing{display:none}
html.is-native.sl-auth-check .native-welcome{display:none!important}
html:not(.sl-auth-check) .native-boot{display:none!important}
.web-landing{width:100vw;margin-left:calc(50% - 50vw);background:#f6f1ff;color:#2b2350;font-family:Lexend,system-ui,sans-serif}
.wl-wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.wl-nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0}
.wl-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;color:#2b2350;text-decoration:none}
.wl-brand img{width:40px;height:40px;border-radius:12px}
.wl-link{font-weight:700;color:#5b3fd0;text-decoration:none}
.wl-hero{display:grid;grid-template-columns:1.1fr .9fr;gap:32px;align-items:center;padding:28px 0 56px}
.wl-hero h1{font-size:clamp(34px,5.4vw,56px);line-height:1.05;margin:0 0 16px;font-weight:800}
.wl-hero p{font-size:19px;line-height:1.5;margin:0 0 24px;color:#4a4270;max-width:34ch}
.wl-cta{display:flex;flex-wrap:wrap;gap:12px}
.wl-btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 26px;border-radius:16px;font-weight:800;font-size:17px;text-decoration:none}
.wl-btn.primary{background:#5b3fd0;color:#fff}
.wl-btn.ghost{background:#fff;color:#5b3fd0;border:2px solid #d9ccff}
.wl-vwrap{display:flex;flex-direction:column;align-items:center;gap:10px}.wl-pause{min-height:44px;padding:0 18px;border-radius:999px;border:2px solid #5b3fd0;background:#fff;color:#3d2a8f;font-weight:700;font-family:inherit;cursor:pointer}.wl-video{width:100%;aspect-ratio:1/1;border-radius:36px;object-fit:cover;background:#c3a8f5;display:block}
.wl-features{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding-bottom:48px}
.wl-card{background:#fff;border-radius:24px;padding:24px;border:1px solid #e7defd}
.wl-card h2{font-size:20px;margin:0 0 8px;font-weight:800}
.wl-card p{margin:0;color:#4a4270;line-height:1.5}
.wl-band{background:#c3a8f5;border-radius:32px;padding:36px 28px;margin-bottom:48px;text-align:center}
.wl-band h2{margin:0 0 8px;font-size:28px;font-weight:800}
.wl-band p{margin:0 auto 20px;max-width:46ch;line-height:1.5}
.wl-foot{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;padding:8px 0 40px;font-size:14px}
.wl-foot a{color:#5b3fd0;text-decoration:none;font-weight:600;display:inline-flex;align-items:center;min-height:32px;min-width:32px}
@media (max-width:760px){.wl-hero{grid-template-columns:1fr;text-align:center}.wl-hero p{margin-left:auto;margin-right:auto}.wl-cta{justify-content:center}.wl-features{grid-template-columns:1fr}.wl-video{max-width:320px;margin:0 auto}}
`;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyLamb · Flashcards, podcasts and practice exams from your notes" },
      { name: "description", content: "StudyLamb turns your class notes into flashcards, memory drills, podcasts and practice exams that adapt to you. Study smarter with Professor Lamby." },
      { property: "og:title", content: "StudyLamb · Study smarter with Professor Lamby" },
      { property: "og:description", content: "Turn class notes into flashcards, podcasts and practice exams that adapt to you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    styles: [{ children: LANDING_CSS }],
    scripts: [
      { children: "try{var c=window.Capacitor;if(c&&c.isNativePlatform&&c.isNativePlatform()){var d=document.documentElement;d.classList.add('is-native');d.classList.add('sl-auth-check')}}catch(e){}" },
    ],
  }),
  component: Landing,
});

function WebLanding() {
  return (
    <div className="web-landing">
      <div className="wl-wrap">
        <nav className="wl-nav" aria-label="Main">
          <Link to="/" className="wl-brand"><BrandLogo compact /> StudyLamb</Link>
          <Link to="/auth" className="wl-link">Sign in</Link>
        </nav>
        <main id="main-content" className="wl-main"><header className="wl-hero">
          <div>
            <h1>Study smarter. Stress less. Ace your finals.</h1>
            <p>Add your class notes. Professor Lamby turns them into flashcards, memory drills, podcasts and practice exams that fit how you learn.</p>
            <div className="wl-cta">
              <Link to="/onboarding" className="wl-btn primary">Get started</Link>
              <Link to="/auth" className="wl-btn ghost">I already have an account</Link>
            </div>
          </div>
          <WaveVideo />
        </header>
        <section className="wl-features" aria-label="What you get">
          <div className="wl-card"><h2>Flashcards from your notes</h2><p>Paste or upload your notes and get cards you can flip, draw on and drill until they stick.</p></div>
          <div className="wl-card"><h2>Podcasts you can hear</h2><p>Listen to your material in short episodes, on the bus or while you walk.</p></div>
          <div className="wl-card"><h2>Practice exams that adapt</h2><p>Quiz yourself by chapter and focus on what you missed.</p></div>
        </section>
        <section className="wl-band">
          <h2>Built to be calm and easy to follow</h2>
          <p>A quiet design, one clear step at a time, made for students who find studying hard to start.</p>
          <Link to="/onboarding" className="wl-btn primary">Try StudyLamb</Link>
        </section>
        </main>
        <footer className="wl-foot">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/support">Support</Link>
          <Link to="/accessibility">Accessibility</Link>
        </footer>
      </div>
    </div>
  );
}

/** Web visitors see the front-facing page. The installed apps see the short welcome: Professor Lamby says hi, Get started goes to setup, existing accounts sign in.
 *  In the installed apps the head script tags the page sl-auth-check before first paint, so the welcome stays hidden behind
 *  the thinking-Lamby splash until the saved session check finishes. A signed-in user goes straight into the app with no
 *  flash of the sign-in screen; only a signed-out visitor ever sees the welcome. */
function WaveVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { ref.current?.pause(); setPlaying(false); }
  }, []);
  const toggle = () => {
    const v = ref.current; if (!v) return;
    if (v.paused) { void v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
  };
  return (
    <div className="wl-vwrap">
      <video ref={ref} className="wl-video" src="/lamby/wave.mp4" poster="/lamby/wave.jpg" autoPlay muted loop playsInline aria-label="Professor Lamby waving hello" />
      <button type="button" className="wl-pause" onClick={toggle} aria-pressed={!playing}>{playing ? "Pause animation" : "Play animation"}</button>
    </div>
  );
}

function Landing() {
  const nav = useNavigate();
  useEffect(() => {
    let settled = false;
    const revealWelcome = () => {
      if (settled) return;
      settled = true;
      document.documentElement.classList.remove("sl-auth-check");
    };
    // If the session check stalls (offline, slow network), never trap a signed-out visitor on the splash.
    const fallback = setTimeout(revealWelcome, 8000);
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session) {
          // Keep sl-auth-check on so the splash holds until the courses route takes over.
          return nav({ to: "/courses", replace: true });
        }
        clearTimeout(fallback);
        revealWelcome();
        // New visitors head into onboarding next: have Lamby's clips in memory so
        // each screen's animation starts right away instead of after a download.
        warmAllLambyClips();
      })
      .catch(() => {
        clearTimeout(fallback);
        revealWelcome();
      });
    return () => clearTimeout(fallback);
  }, []);
  return (
    <>
      <WebLanding />
      <div className="native-boot">
        <StudySplash />
      </div>
      <main className="welcome-page native-welcome" aria-label="Welcome to StudyLamb">
        <div className="welcome-hero">
          <div className="welcome-lamby onb-lamby-float"><BrandLogo /></div>
          <h2 className="page-title welcome-title">StudyLamb</h2>
          <p className="welcome-tag">Study smarter. Stress less. Ace your finals!</p>
        </div>
        <div className="welcome-actions">
          <Link to="/onboarding" className="gummy-btn w-full" data-variant="primary">Get started</Link>
          <Link to="/auth" className="gummy-btn w-full" data-variant="ghost">I already have an account</Link>
        </div>
      </main>
    </>
  );
}
