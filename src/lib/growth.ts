/**
 * Native-only extras in the iPhone and Android apps: GoMarketMe and SideShift creator tracking and the system contact picker.
 * Older app versions do not have the plugin, so every call is guarded and safe on the web.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type Growth = {
  start(): Promise<{ started: boolean }>;
  redeemCode(o: { code: string }): Promise<{ confirmed: boolean }>;
  syncPurchases(): Promise<void>;
  pickContacts(): Promise<{ phones: string[] }>;
};

const plugin = registerPlugin<Growth>("StudyLambGrowth");

export const hasNativeExtras = () => typeof window !== "undefined" && Capacitor.isPluginAvailable("StudyLambGrowth");

/** Creator tracking is for people 13 and older only. Unknown age counts as not allowed. */
export const oldEnough = (age: unknown) => Number(age) >= 13;

let started: Promise<boolean> | null = null;

export function startCreatorTracking(age: unknown): Promise<boolean> {
  if (!hasNativeExtras() || !oldEnough(age)) return Promise.resolve(false);
  started ??= plugin.start().then((r) => r.started).catch(() => false);
  return started;
}

/** False means the code was saved but could not be checked on the spot. */
export async function redeemCreatorCode(code: string, age: unknown): Promise<boolean> {
  if (!(await startCreatorTracking(age))) throw new Error("Creator codes aren't available right now.");
  return (await plugin.redeemCode({ code: code.trim() })).confirmed;
}

/** Report a finished store purchase. Never blocks or fails the purchase itself. */
export async function syncCreatorSale(): Promise<void> {
  if (!started || !(await started)) return;
  await Promise.race([plugin.syncPurchases().catch(() => undefined), new Promise<void>((r) => setTimeout(r, 5_000))]);
}

export const pickContactPhones = async () => (await plugin.pickContacts()).phones;
