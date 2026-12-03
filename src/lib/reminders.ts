// Daily study reminder. iPhone app: real iOS notification permission prompt (local notifications).
// Browser: falls back to the web Notification prompt.
type Cap = { isNativePlatform?: () => boolean };

export async function askForReminders(minutes: number): Promise<boolean> {
  const cap = (window as unknown as { Capacitor?: Cap }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    let st = await LocalNotifications.checkPermissions();
    if (st.display === "prompt" || st.display === "prompt-with-rationale") st = await LocalNotifications.requestPermissions();
    if (st.display !== "granted") return false;
    await LocalNotifications.cancel({ notifications: [{ id: 7001 }] }).catch(() => undefined);
    await LocalNotifications.schedule({
      notifications: [{
        id: 7001,
        title: "StudyLamb",
        body: `Time for today's ${minutes} minutes!`,
        schedule: { on: { hour: 18, minute: 0 }, allowWhileIdle: true },
      }],
    });
    return true;
  }
  if ("Notification" in window && Notification.permission === "default") return (await Notification.requestPermission()) === "granted";
  return "Notification" in window && Notification.permission === "granted";
}
