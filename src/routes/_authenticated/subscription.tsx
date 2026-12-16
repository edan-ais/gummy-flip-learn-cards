import { InviteBanner } from "@/components/study/InviteBanner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { topUpReviewAccount } from "@/lib/iap.functions";
import { Banknote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GEM_COST } from "@/lib/gems";
import { useGems } from "@/lib/gems-client";
import { BrainBucksPacks } from "@/components/study/BrainBucksPacks";

export const Route = createFileRoute("/_authenticated/subscription")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Subscription · StudyLamb" }, { property: "og:title", content: "Subscription · StudyLamb" }, { property: "og:description", content: "BrainBucks power the smart tools in StudyLamb: building study sets, podcasts and read-aloud." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "BrainBucks power the smart tools in StudyLamb: building study sets, podcasts and read-aloud." },
    ],
  }),
  component: Subscription,
});

const USES = [
  { label: "Build a study set from notes", cost: `${GEM_COST.parseBase + GEM_COST.parsePer30k}+` },
  { label: "Each PDF or photo to read", cost: `+${GEM_COST.ocrPerFile}` },
  { label: "Abstract podcast episode", cost: `${GEM_COST.episode}` },
  { label: "New read-aloud clip", cost: `${GEM_COST.speechClip}` },
  { label: "Spoken note to text", cost: `${GEM_COST.transcription}` },
];

function Subscription() {
  const { balance, refresh } = useGems();
  const topUp = useServerFn(topUpReviewAccount);
  useEffect(() => {
    // Only the App Review demo account is ever credited; the server checks the email.
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email?.toLowerCase() === "studylamb.review@waiwiser.com") topUp().then((r) => { if (r.credited) refresh(); }).catch(() => {});
    });
  }, []);
  const ledger = useQuery({
    queryKey: ["gem-ledger"],
    queryFn: async () =>
      (await supabase.from("gem_ledger").select("id,delta,reason,created_at").order("created_at", { ascending: false }).limit(10)).data ?? [],
  });
  return (
    <main className="page">
      <div className="sub-balance gummy-card animate-rise">
        <Banknote size={28} className="gem-icon" aria-hidden />
        <p className="sub-balance-n">{balance ?? "…"}</p>
        <p className="profile-note">BrainBucks power the smart tools. Replaying audio you already made is free.</p>
      </div>

      <InviteBanner />

      <h2 className="section-head">Get BrainBucks</h2>
      <BrainBucksPacks />

      <h2 className="section-head">What BrainBucks do</h2>
      <ul className="gummy-card divide-y p-0">
        {USES.map((u) => (
          <li key={u.label} className="flex justify-between gap-3 px-4 py-3">
            <span>{u.label}</span>
            <span className="font-bold">{u.cost}</span>
          </li>
        ))}
      </ul>

      {!!ledger.data?.length && (
        <>
          <h2 className="section-head">Recent</h2>
          <ul className="gummy-card divide-y p-0">
            {ledger.data.map((l) => (
              <li key={l.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span>{l.reason}</span>
                <span className="font-bold" data-tone={l.delta > 0 ? "ok" : undefined}>
                  {l.delta > 0 ? `+${l.delta}` : l.delta}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
