import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { StudySplash } from "@/components/study/BrandLogo";

type Search = { next?: string };
const safeNext = (r?: string) => (r && r.startsWith("/") && !r.startsWith("//") ? r : undefined);

export const Route = createFileRoute("/_authenticated/start")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({ next: typeof s.next === "string" ? s.next : undefined }),
  head: () => ({ meta: [{ title: "Start studying · StudyLamb" }, { name: "description", content: "Continue to your first StudyLamb lesson." }, { property: "og:title", content: "Start studying · StudyLamb" }, { property: "og:description", content: "Continue to your first StudyLamb lesson." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Start,
});

/** Hand-off after onboarding. Both paywalls now live inside onboarding, so this goes straight into the first lesson. */
function Start() {
  const nav = useNavigate();
  const { next } = Route.useSearch();
  useEffect(() => {
    let alive = true;
    (async () => {
      const target = safeNext(next);
      if (target) return nav({ to: target, replace: true });
      const { data } = await supabase.from("exams").select("id").order("is_sample", { ascending: true }).order("created_at", { ascending: false }).limit(1);
      if (!alive) return;
      const id = data?.[0]?.id;
      if (id) nav({ to: "/exam/$examId", params: { examId: id }, replace: true });
      else nav({ to: "/courses", replace: true });
    })();
    return () => { alive = false; };
  }, []);
  return <StudySplash />;
}
