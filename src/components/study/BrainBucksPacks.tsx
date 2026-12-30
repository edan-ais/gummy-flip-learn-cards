import { useEffect, useState } from "react";
import { Banknote, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { FIRST_OFFERS, GEM_PACKS } from "@/lib/gems";
import { supabase } from "@/integrations/supabase/client";
import { useGems, actionError } from "@/lib/gems-client";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/stores";
import { restoreStorePurchases, buyAndRedeem, isStoreApp, loadApplePrices, storeName, type ApplePrice } from "@/lib/iap";
import { redeemApplePurchase, redeemGooglePurchase } from "@/lib/iap.functions";
import { CreatorCode } from "@/components/study/CreatorCode";

/** In the iPhone and Android apps packs are in-app purchases; the web only points to the apps. */
export function BrainBucksPacks({ only, onPurchased }: { only?: string; onPurchased?: () => void } = {}) {
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isStoreApp()), []);
  return ios ? <ApplePacks only={only} onPurchased={onPurchased} /> : <WebPacks />;
}

function RestoreButton() {
  const redeemApple = useServerFn(redeemApplePurchase);
  const redeemGoogle = useServerFn(redeemGooglePurchase);
  const { refresh } = useGems();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Sign in to restore purchases.");
      await restoreStorePurchases(data.user.id, redeemApple, redeemGoogle);
      refresh();
      toast.success("Purchases restored.");
    } catch (e) { actionError(e, "Couldn't restore purchases."); }
    finally { setBusy(false); }
  };
  return <Button variant="ghost" className="brainbucks-restore" disabled={busy} onClick={() => void go()}>{busy ? <Loader2 className="animate-spin" size={16} /> : <RotateCcw size={16} />} Restore Purchases</Button>;
}

/** The website sells nothing: BrainBucks are only sold inside the iPhone and Android apps. */
function WebPacks() {
  return <div className="brainbucks-packs">
    <p className="caption">BrainBucks are sold in the StudyLamb app for <a className="underline" href={APP_STORE_URL}>iPhone</a> and <a className="underline" href={GOOGLE_PLAY_URL}>Android</a>.</p>
  </div>;
}

function ApplePacks({ only, onPurchased }: { only?: string; onPurchased?: () => void }) {
  const redeemApple = useServerFn(redeemApplePurchase);
  const redeemGoogle = useServerFn(redeemGooglePurchase);
  const { refresh } = useGems();
  const [prices, setPrices] = useState<ApplePrice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { loadApplePrices().then(setPrices).catch(() => setPrices({})); }, []);

  const buy = async (packId: string, gems: number) => {
    setBusy(packId);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Sign in to buy BrainBucks.");
      await buyAndRedeem(packId, data.user.id, redeemApple, redeemGoogle);
      refresh();
      toast.success(`${gems} BrainBucks added.`);
      onPurchased?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (!/cancel/i.test(msg)) actionError(e, "The purchase didn't go through.");
    } finally {
      setBusy(null);
    }
  };

  return <div className="brainbucks-packs">
    {GEM_PACKS.filter((p) => !only || p.id === only).map((pack) => <Button key={pack.id} variant="outline" className="brainbucks-pack" disabled={busy !== null || !prices?.[pack.id]} onClick={() => void buy(pack.id, pack.gems)}>
      {busy === pack.id ? <Loader2 className="animate-spin" size={22} /> : <Banknote className="gem-icon" size={22} />}
      <span>{pack.gems} BrainBucks</span>
      <strong>{prices?.[pack.id] ?? "…"}</strong>
    </Button>)}
    <CreatorCode />
    <RestoreButton />
  </div>;
}

/** Second paywall: two one-time first-launch offers. Apple in-app purchases in the iPhone app. */
export function OfferPacks({ onPurchased }: { onPurchased?: () => void }) {
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isStoreApp()), []);
  const redeemApple = useServerFn(redeemApplePurchase);
  const redeemGoogle = useServerFn(redeemGooglePurchase);
  const { refresh } = useGems();
  const [prices, setPrices] = useState<ApplePrice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (ios) loadApplePrices().then(setPrices).catch(() => setPrices({})); }, [ios]);

  const buy = async (id: string, gems: number) => {
    setBusy(id);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Sign in to buy BrainBucks.");
      await buyAndRedeem(id, data.user.id, redeemApple, redeemGoogle);
      refresh();
      toast.success(`${gems} BrainBucks added.`);
      onPurchased?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (!/cancel/i.test(msg)) actionError(e, "The purchase didn't go through.");
    } finally {
      setBusy(null);
    }
  };

  if (!ios) return <WebPacks />;
  return <div className="brainbucks-packs">
    {FIRST_OFFERS.map((o) => <Button key={o.id} variant="outline" className="brainbucks-pack" disabled={busy !== null || !prices?.[o.id]} onClick={() => void buy(o.id, o.gems)}>
      {busy === o.id ? <Loader2 className="animate-spin" size={22} /> : <Banknote className="gem-icon" size={22} />}
      <span><b>{o.name}</b><br />{o.gems} BrainBucks <small>({o.note})</small></span>
      <strong>{prices?.[o.id] ?? "…"}</strong>
    </Button>)}
    <CreatorCode />
    <RestoreButton />
    <p className="caption">{`One-time offers. Handled by ${storeName()} and added right away.`}</p>
  </div>;
}
