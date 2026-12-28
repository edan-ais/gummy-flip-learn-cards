/** Client side of in-app purchases: Apple in the iPhone app, Google Play Billing in the Android app (the web never calls this). */
import { APPLE_PACKS } from "./gems";
import { syncCreatorSale } from "./growth";

type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string };
export function isIosApp() {
  if (typeof window === "undefined") return false;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return Boolean(c?.isNativePlatform?.() && c.getPlatform?.() === "ios");
}

export function isAndroidApp() {
  if (typeof window === "undefined") return false;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return Boolean(c?.isNativePlatform?.() && c.getPlatform?.() === "android");
}

/** True in either store app. */
export const isStoreApp = () => isIosApp() || isAndroidApp();
export const storeName = () => (isAndroidApp() ? "Google Play" : "Apple");

export type ApplePrice = Record<string, string>;

/** Localized prices straight from the store (App Store or Google Play), keyed by pack id. */
export async function loadApplePrices(): Promise<ApplePrice> {
  const { NativePurchases } = await import("@capgo/native-purchases");
  const { products } = await NativePurchases.getProducts({ productIdentifiers: APPLE_PACKS.map((p) => p.productId) });
  const out: ApplePrice = {};
  for (const pack of APPLE_PACKS) {
    const p = products.find((x) => x.identifier === pack.productId);
    if (p) out[pack.id] = p.priceString;
  }
  return out;
}

/** Buy a pack with Apple. Returns the signed transaction for the server to verify and credit. */
export async function buyWithApple(packId: string, userId: string) {
  const pack = APPLE_PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error("That pack isn't available.");
  const { NativePurchases } = await import("@capgo/native-purchases");
  const tx = await NativePurchases.purchaseProduct({ productIdentifier: pack.productId, quantity: 1, appAccountToken: userId });
  if (!tx.jwsRepresentation) throw new Error("Apple didn't return a purchase record. You weren't charged twice; try again.");
  return tx.jwsRepresentation;
}

/**
 * Buy a pack with Google Play. Returns the purchase token for the server to verify with Google, credit and consume.
 * The plugin must not consume or acknowledge on its own: the server does both after crediting, so a crash in between
 * never loses a paid purchase (Google refunds anything not acknowledged within 3 days).
 */
export async function buyWithGoogle(packId: string, userId: string) {
  const pack = APPLE_PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error("That pack isn't available.");
  const { NativePurchases, PURCHASE_TYPE } = await import("@capgo/native-purchases");
  const tx = await NativePurchases.purchaseProduct({
    productIdentifier: pack.productId,
    productType: PURCHASE_TYPE.INAPP,
    quantity: 1,
    appAccountToken: userId,
    isConsumable: false,
    autoAcknowledgePurchases: false,
  });
  if (!tx.purchaseToken) throw new Error("Google Play didn't return a purchase record. Try again; you won't be charged twice.");
  return { productId: pack.productId, purchaseToken: tx.purchaseToken };
}

/** Buy in whichever store app this is and credit BrainBucks through the matching server function. */
export async function buyAndRedeem(
  packId: string,
  userId: string,
  redeemApple: (a: { data: { jws: string } }) => Promise<unknown>,
  redeemGoogle: (a: { data: { productId: string; purchaseToken: string } }) => Promise<unknown>,
) {
  // The creator sale is reported first: our server consumes the Google purchase when it credits it.
  if (isAndroidApp()) {
    const data = await buyWithGoogle(packId, userId);
    await syncCreatorSale();
    return redeemGoogle({ data });
  }
  const jws = await buyWithApple(packId, userId);
  await syncCreatorSale();
  return redeemApple({ data: { jws } });
}

/** Restore Purchases: ask the store to sync, then re-send any purchase it still lists. The server credits each once only. */
export async function restoreStorePurchases(
  userId: string,
  redeemApple: (a: { data: { jws: string } }) => Promise<unknown>,
  redeemGoogle: (a: { data: { productId: string; purchaseToken: string } }) => Promise<unknown>,
) {
  const { NativePurchases } = await import("@capgo/native-purchases");
  if (isAndroidApp()) {
    const { purchases } = await NativePurchases.getPurchases();
    let n = 0;
    for (const t of purchases) { if (t.purchaseToken && t.productIdentifier) { try { await redeemGoogle({ data: { productId: t.productIdentifier, purchaseToken: t.purchaseToken } }); n++; } catch { /* Not ours or already used. */ } } }
    return n;
  }
  try { await NativePurchases.restorePurchases(); } catch { /* Fall through to the list. */ }
  const { purchases } = await NativePurchases.getPurchases({ appAccountToken: userId });
  let n = 0;
  for (const t of purchases) { if (t.jwsRepresentation) { try { await redeemApple({ data: { jws: t.jwsRepresentation } }); n++; } catch { /* Skip ones that can't be verified. */ } } }
  return n;
}
