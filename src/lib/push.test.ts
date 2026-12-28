import { describe, expect, it, vi } from "vitest";
import { clearPushTokens, registerForPush } from "./push";

const mocks = vi.hoisted(() => ({ platform: "android", ready: true, requestPermissions: vi.fn(async () => ({ receive: "denied" })) }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => mocks.platform } }));
vi.mock("@/lib/reminders", () => ({ remindersOn: () => mocks.ready }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@capacitor/push-notifications", () => ({ PushNotifications: { requestPermissions: mocks.requestPermissions } }));

describe("server push uses APNs only", () => {
  it.each(["android", "web"])("never invokes the bridge on %s, even with reminders on", async (platform) => {
    mocks.platform = platform;
    await expect(registerForPush()).resolves.toBe(false);
    await expect(clearPushTokens()).resolves.toBeUndefined();
    expect(mocks.requestPermissions).not.toHaveBeenCalled();
  });
  it("keeps the iOS permission flow when reminders are enabled", async () => {
    mocks.platform = "ios";
    mocks.ready = false;
    await registerForPush();
    expect(mocks.requestPermissions).not.toHaveBeenCalled();
    mocks.ready = true;
    await registerForPush();
    expect(mocks.requestPermissions).toHaveBeenCalledTimes(1);
  });
});
