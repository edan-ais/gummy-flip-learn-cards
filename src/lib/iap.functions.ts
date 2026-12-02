import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { APPLE_BUNDLE_ID, APPLE_PACKS } from "./gems";

/**
 * Credit BrainBucks for an Apple in-app purchase. The signed transaction is verified against Apple's
 * certificate chain on the server; the browser is never trusted to say what was bought.
 * Crediting is keyed by Apple's transaction id, so a retried or replayed purchase never credits twice.
 */
export const redeemApplePurchase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ jws: z.string().min(20).max(20000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { verifyAppleJws } = await import("./apple-iap.server");
    let tx;
    try {
      tx = await verifyAppleJws(data.jws);
    } catch {
      throw new Error("We couldn't verify that purchase with Apple. No BrainBucks were added; contact support if you were charged.");
    }
    const pack = APPLE_PACKS.find((p) => p.productId === tx.productId);
    if (tx.bundleId !== APPLE_BUNDLE_ID || !pack) throw new Error("That purchase isn't a BrainBucks pack.");
    if (tx.revocationDate) throw new Error("Apple refunded that purchase, so no BrainBucks were added.");
    if (!tx.appAccountToken || tx.appAccountToken.toLowerCase() !== context.userId.toLowerCase()) {
      throw new Error("That purchase belongs to a different StudyLamb account.");
    }
    const gems = pack.gems * Math.max(1, tx.quantity ?? 1);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("credit_gems", {
      _user: context.userId,
      _amount: gems,
      _reason: `Bought ${gems} BrainBucks (App Store)`,
      _ref: `apple:${tx.originalTransactionId ?? tx.transactionId}:${tx.transactionId}` as unknown as string,
    });
    // A duplicate ref means this transaction was already credited: report success without crediting again.
    if (error && !/duplicate|gem_ledger_ref_uniq/i.test(error.message)) {
      throw new Error("Apple confirmed the purchase but adding BrainBucks failed. Open StudyLamb again and they'll be added.");
    }
    return { ok: true, gems, already: Boolean(error) };
  });

/** Apple requires in-app account deletion. Removes the signed-in user; their study data cascades with the account. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) throw new Error("We couldn't delete your account just now. Try again, or contact support.");
    return { ok: true };
  });

/** App Review demo account: tops its balance up to 100 BrainBucks once (welcome 25 + 75), so a reviewer can try every tool. */
const REVIEW_EMAIL = "studylamb.review@waiwiser.com";
export const topUpReviewAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (data.user?.email?.toLowerCase() !== REVIEW_EMAIL) return { credited: false };
    const { error } = await supabaseAdmin.rpc("credit_gems", {
      _user: context.userId,
      _amount: 75,
      _reason: "App Review demo top-up",
      _ref: "review-topup:v1" as unknown as string,
    });
    if (error && !/duplicate|gem_ledger_ref_uniq/i.test(error.message)) throw new Error("Top-up failed.");
    return { credited: !error };
  });
