import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GEM_COST, WELCOME_GEMS } from "@/lib/gems";
import { BrandLogo } from "@/components/study/BrandLogo";
import { BrainBucksPacks, OfferPacks } from "@/components/study/BrainBucksPacks";
import { Button } from "@/components/ui/button";

type Search = { next?: string };
const safeNext = (r?: string) => (r && r.startsWith("/") && !r.startsWith("//") ? r : undefined);

export const Route = createFileRoute("/_authenticated/start")({
  validateSearch: (s: Record<string, unknown>): Search => ({ next: typeof s.next === "string" ? s.next : undefined }),
  head: () => ({ meta: [{ title: "Welcome · StudyLamb" }, { name: "robots", content: "noindex" }] }),
  component: Start,
});

/** Last onboarding screen: BrainBucks, with a way out. Then straight into the first lesson. */
function Start() {
  const nav = useNavigate();
  const { next } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState(false); // second paywall, only if the first was dismissed

  const begin = async () => {
    setBusy(true);
    const target = safeNext(next);
    if (target) return nav({ to: target, replace: true });
    const { data } = await supabase.from("exams").select("id").order("is_sample", { ascending: false }).order("created_at").limit(1);
    const id = data?.[0]?.id;
    if (id) nav({ to: "/exam/$examId", params: { examId: id }, replace: true });
    else nav({ to: "/courses", replace: true });
  };

  const dismiss = () => {
    // Second paywall: once, on first launch, and only if the first was dismissed.
    let seen = false;
    try { seen = localStorage.getItem("studylamb.offer2") === "1"; localStorage.setItem("studylamb.offer2", "1"); } catch { /* ignore */ }
    if (offer || seen) return begin();
    setOffer(true);
  };

  return (
    <main className="start-page" aria-label="Get BrainBucks">
      <button type="button" className="onb-back start-close" onClick={dismiss} aria-label="Skip for now" disabled={busy}><X size={20} aria-hidden /></button>
      <div className="start-hero">
        <div className="onb-lamby-float"><BrandLogo /></div>
        <h1 className="page-title">{offer ? "Two first-timer offers" : "Power up Lamby"}</h1>
        <p className="start-sub">{offer ? "Bonus BrainBucks, once, at the same price. Never shown again." : null}{!offer && <>You start with {WELCOME_GEMS} free BrainBucks. Get more any time for new study sets, podcasts and read-aloud.</>}</p>
      </div>
      {offer ? <OfferPacks onPurchased={begin} /> : <BrainBucksPacks onPurchased={begin} />}
      <ul className="start-uses">
        <li>Build a study set from notes <b>{GEM_COST.parseBase + GEM_COST.parsePer30k}+</b></li>
        <li>Abstract podcast episode <b>{GEM_COST.episode}</b></li>
        <li>New read-aloud clip <b>{GEM_COST.speechClip}</b></li>
      </ul>
      <div className="start-actions">
        <Button className="gummy-btn w-full" data-variant="primary" onClick={dismiss} disabled={busy}>Start my first lesson</Button>
        <button type="button" className="onb-ghost" onClick={dismiss} disabled={busy}>{offer ? "No thanks" : "Maybe later"}</button>
      </div>
    </main>
  );
}
