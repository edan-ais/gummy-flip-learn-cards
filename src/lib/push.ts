// Real push notifications (APNs on iPhone, FCM on Android later).
// INERT until the native app ships with the push plugin AND the user has opted in:
// registration failures are swallowed, nothing is shown, nothing is sent.
// Tokens live in profiles.settings.pushTokens - the app's existing settings-JSON
// store, so no schema change is needed.
import { supabase } from "@/integrations/supabase/client";
import { Capacitor } from "@capacitor/core";
import { remindersOn } from "@/lib/reminders";

// Tokens here are APNs tokens. Android bundles do not have Firebase configured.
// Calling Android's installed Push Notifications plugin without Firebase can crash natively.
const supportsApplePush = () => Capacitor.getPlatform() === "ios";

async function plugin() {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  return PushNotifications;
}

type TokenRow = { token: string; platform: string; updatedAt: string };

async function saveToken(value: string): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return;
  const { data: prof } = await supabase.from("profiles").select("settings").eq("id", u.user.id).maybeSingle();
  const settings = (prof?.settings ?? {}) as Record<string, unknown> & { pushTokens?: TokenRow[] };
  const list = Array.isArray(settings.pushTokens) ? settings.pushTokens : [];
  const next = [...list.filter((t) => t.token !== value), { token: value, platform: "ios", updatedAt: new Date().toISOString() }].slice(-5);
  await supabase.from("profiles").upsert({ id: u.user.id, settings: { ...settings, pushTokens: next } });
}

/**
 * Remove THIS device's token on opt-out or sign-out. Other devices keep theirs.
 * The token is learned by re-registering: if the OS refuses (permission revoked
 * or plugin missing) we remove nothing rather than wiping other devices.
 */
export async function clearPushTokens(): Promise<void> {
  if (!supportsApplePush()) return;
  try {
    const PN = await plugin();
    const token = await new Promise<string | null>((resolve) => {
      let done = false;
      const finish = (v: string | null) => { if (!done) { done = true; resolve(v); } };
      PN.addListener("registration", ({ value }) => finish(value));
      PN.addListener("registrationError", () => finish(null));
      void PN.register();
      setTimeout(() => finish(null), 8_000);
    });
    if (!token) return; // token unknown: leave every stored entry alone
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { data: prof } = await supabase.from("profiles").select("settings").eq("id", u.user.id).maybeSingle();
    const settings = (prof?.settings ?? {}) as Record<string, unknown> & { pushTokens?: TokenRow[] };
    const list = Array.isArray(settings.pushTokens) ? settings.pushTokens : [];
    const next = list.filter((t) => t.token !== token);
    if (next.length === list.length) return;
    const { pushTokens: _drop, ...rest } = settings;
    await supabase.from("profiles").upsert({ id: u.user.id, settings: (next.length ? { ...rest, pushTokens: next } : rest) as never });
  } catch { /* best effort */ }
}

/**
 * Register this device for push and save its token in profiles.settings.pushTokens.
 * Reuses the reminder opt-in: runs only when reminders are on, so the OS
 * permission was already granted by the reminders flow and no new prompt appears.
 * Never throws.
 */
export async function registerForPush(): Promise<boolean> {
  if (!supportsApplePush() || !remindersOn()) return false;
  try {
    const PN = await plugin();
    const perm = await PN.requestPermissions();
    if (perm.receive !== "granted") return false;
    const saved = new Promise<void>((resolve) => {
      const done = () => resolve();
      PN.addListener("registration", ({ value }) => {
        void saveToken(value).catch(() => undefined).finally(done);
      });
      PN.addListener("registrationError", () => done());
      void PN.register();
      setTimeout(done, 10_000);
    });
    await saved;
    return true;
  } catch {
    return false; // installed app predates the push plugin
  }
}
