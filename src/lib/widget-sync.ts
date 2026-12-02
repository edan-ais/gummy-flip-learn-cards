/** Sends "cards due" and "study streak" to the iPhone home-screen widgets. iPhone app only; the web does nothing. */
import { registerPlugin } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { isIosApp } from "./iap";

type Bridge = { update(d: { due: number; streak: number; name: string }): Promise<void> };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export async function syncWidgets() {
  if (!isIosApp()) return;
  try {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { data } = await supabase.from("review_state").select("due_at,updated_at").limit(5000);
    const rows = data ?? [];
    const now = Date.now();
    const due = rows.filter((r) => new Date(r.due_at).getTime() <= now).length;
    const days = new Set(rows.map((r) => dayKey(new Date(r.updated_at))));
    let streak = 0;
    const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // today not studied yet: streak is still alive until midnight
    while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
    const bridge = registerPlugin<Bridge>("StudyLambWidget");
    await bridge.update({ due, streak, name: String(u.user.user_metadata?.name ?? "") });
  } catch {
    /* widgets are a bonus; never break the app */
  }
}
