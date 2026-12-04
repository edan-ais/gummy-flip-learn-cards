import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { BrandLogo } from "@/components/study/BrandLogo";
import { supabase } from "@/integrations/supabase/client";
import { warmAllLambyClips } from "@/lib/lamby-clips";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyLamb · Flashcards, podcasts and practice exams" },
      { name: "description", content: "Upload your class notes and get flashcards, memory drills, podcasts and practice exams that adapt to you." },
      { property: "og:title", content: "StudyLamb" },
      { property: "og:description", content: "Turn class notes into flashcards, podcasts and practice exams that adapt to you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

/** First page: Professor Lamby says hi. Get started swipes into the setup screens; existing accounts go to sign in. */
function Landing() {
  const nav = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) return nav({ to: "/courses", replace: true });
      // New visitors head into onboarding next: have Lamby's clips in memory so
      // each screen's animation starts right away instead of after a download.
      warmAllLambyClips();
    });
  }, []);
  return (
    <main className="welcome-page" aria-label="Welcome to StudyLamb">
      <div className="welcome-hero">
        <div className="welcome-lamby onb-lamby-float"><BrandLogo /></div>
        <h1 className="page-title welcome-title">StudyLamb</h1>
        <p className="welcome-tag">Study smarter. Stress less. Ace your finals!</p>
      </div>
      <div className="welcome-actions">
        <Link to="/onboarding" className="gummy-btn w-full" data-variant="primary">Get started</Link>
        <Link to="/auth" className="gummy-btn w-full" data-variant="ghost">I already have an account</Link>
      </div>
    </main>
  );
}
