/** Client side of Apple in-app purchases (iPhone app only; the web never calls this). */
import { APPLE_PACKS } from "./gems";

type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string };
export function isIosApp() {
  if (typeof window === "undefined") return false;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return Boolean(c?.isNativePlatform?.() && c.getPlatform?.() === "ios");
}

export type ApplePrice = Record<string, string>;

/** Localized prices straight from the App Store, keyed by pack id. */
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
