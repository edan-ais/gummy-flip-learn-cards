import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { BrandLogo, StudySplash } from "@/components/study/BrandLogo";
import { LambyClip, MARKETING_CSS, MktFooter, MktNav, StoreBadges } from "@/components/web/Marketing";
import { supabase } from "@/integrations/supabase/client";
import { warmAllLambyClips } from "@/lib/lamby-clips";

// The installed iPhone and Android apps keep the short welcome screen. A browser gets a small front-facing page first.
// The native check runs in the head so the right one shows from the first paint (no flash, no hydration mismatch).
const LANDING_CSS = MARKETING_CSS + `
html:not(.is-native) .native-welcome{display:none!important}
html.is-native .web-landing{display:none}
html.is-native.sl-auth-check .native-welcome{display:none!important}
html:not(.sl-auth-check) .native-boot{display:none!important}
`;

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "StudyLamb · Flashcards, podcasts and practice exams from your notes" },
      { name: "description", content: "StudyLamb turns your class notes into flashcards, memory drills, podcasts and practice exams that adapt to you. Built by childhood educators and therapists, and especially helpful for students with ADHD and dyslexia." },
      { property: "og:title", content: "StudyLamb · Study smarter with Professor Lamby" },
      { property: "og:description", content: "Built by childhood educators and therapists. Especially helpful for students with ADHD and dyslexia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    styles: [{ children: LANDING_CSS }],
    scripts: [
      { children: "try{var c=window.Capacitor;if(c&&c.isNativePlatform&&c.isNativePlatform()){var d=document.documentElement;d.classList.add('is-native');d.classList.add('sl-auth-check');setTimeout(function(){d.classList.remove('sl-auth-check')},9000)}}catch(e){}" },
    ],
  }),
  // The inline watchdog reveals the server-rendered welcome if native hydration never starts.
  component: Landing,
});

const SUBJECTS = [["science", "Science"], ["math", "Math"], ["reading", "Reading"], ["history", "History"], ["languages", "Languages"], ["art", "Art"], ["music", "Music"]] as const;

function WebLanding() {
  return (
    <div className="web-landing">
      <MktNav />
      <main id="main-content" className="wl-main">
        <div className="wl-wrap">
          <header className="wl-hero">
            <LambyClip name="wave" label="Professor Lamby waving hello" controls eager />
            <div className="wl-hero-copy">
              <h1>The calm, fun way to study for any class!</h1>
              <p className="wl-hero-sub">Built by childhood educators and therapists. Especially helpful for students with ADHD and dyslexia.</p>
              <div className="wl-cta">
                <Link to="/onboarding" className="wl-btn primary">Get started</Link>
                <Link to="/auth" className="wl-btn ghost">I already have an account</Link>
              </div>
            </div>
          </header>
        </div>
        <div className="wl-strip">
          <div className="wl-wrap">
            <ul aria-label="Classes you can study">
              {SUBJECTS.map(([file, name]) => (
                <li key={file}><img src={`/lamby/classes/${file}.webp`} alt="" width={38} height={38} loading="lazy" />{name}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="wl-wrap">
          <section className="wl-row">
            <div><h2>From your notes</h2><p>Upload a chapter, snap a photo or paste your notes. Professor Lamby turns them into flashcards, memory drills, podcasts and practice exams.</p></div>
            <LambyClip name="read" label="Professor Lamby reading a book" />
          </section>
          <section className="wl-row">
            <div><h2>Backed by science</h2><p>Things you know come back less often. Things that are still tricky come back sooner, so your study time goes where it helps most.</p></div>
            <LambyClip name="think" label="Professor Lamby thinking" />
          </section>
          <section className="wl-row">
            <div><h2>Calm by design</h2><p>One clear step at a time, with no countdown timers. Small wins add up, and Professor Lamby cheers for your effort.</p></div>
            <LambyClip name="cheer" label="Professor Lamby cheering" />
          </section>
          <section className="wl-row">
            <div><h2>Built by educators and therapists</h2><p>StudyLamb is built by childhood educators and therapists. It is especially helpful for students with ADHD and dyslexia: read it, hear it or draw on it, with easy-read spacing, read-aloud and focus tools built in.</p></div>
            <LambyClip name="thumbsup" label="Professor Lamby giving a thumbs up" />
          </section>
          <section className="wl-any">
            <h2>Study anytime, anywhere</h2>
            <p>StudyLamb is on Google Play now. The iPhone app is coming soon.</p>
            <StoreBadges />
          </section>
        </div>
        <section className="wl-final">
          <h2>Study smarter with StudyLamb</h2>
          <Link to="/onboarding" className="wl-btn light">Get started</Link>
        </section>
      </main>
      <MktFooter />
    </div>
  );
}

/** Web visitors see the front-facing page. The installed apps see the short welcome: Professor Lamby says hi, Get started goes to setup, existing accounts sign in.
 *  In the installed apps the head script tags the page sl-auth-check before first paint, so the welcome stays hidden behind
 *  the thinking-Lamby splash until the saved session check finishes. A signed-in user goes straight into the app with no
 *  flash of the sign-in screen; only a signed-out visitor ever sees the welcome. */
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
