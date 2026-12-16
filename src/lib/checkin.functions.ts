import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  EMPTY_CHECKIN, boxEarnedOn, checkinStatus, isDayKey, isFoodId, pickPrize, withCheckin, withSnack, type CheckinState,
} from "./checkin";

const Input = z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/** The device's calendar day may differ from the server's by at most one day (time zones). Anything else is refused. */
function dayOk(today: string) {
  if (!isDayKey(today)) return false;
  const diff = Math.abs(Date.parse(`${today}T00:00:00Z`) - Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z"));
  return diff <= 86_400_000;
}

async function load(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("profiles").select("settings").eq("id", userId).maybeSingle();
  const settings = ((data?.settings as Record<string, unknown> | null) ?? {}) as Record<string, unknown>;
  const raw = (settings.checkin ?? {}) as Partial<CheckinState>;
  const state: CheckinState = {
    days: Array.isArray(raw.days) ? raw.days.filter(isDayKey) : [],
    claimed: isDayKey(raw.claimed) ? raw.claimed : null,
    boxes: Array.isArray(raw.boxes) ? raw.boxes.slice(-5) : [],
    foods: Object.fromEntries(Object.entries((raw.foods && typeof raw.foods === "object" ? raw.foods : {}) as Record<string, unknown>).filter((e): e is [string, string] => isDayKey(e[0]) && isFoodId(e[1]))),
  };
  return { supabaseAdmin, settings, state: { ...EMPTY_CHECKIN, ...state } };
}

async function save(supabaseAdmin: Awaited<ReturnType<typeof load>>["supabaseAdmin"], userId: string, settings: Record<string, unknown>, state: CheckinState) {
  // Read-modify-write on the settings object so the student's other settings are never lost.
  const { error } = await supabaseAdmin.from("profiles").upsert({ id: userId, settings: { ...settings, checkin: state } as never });
  if (error) throw new Error("Couldn't save your check-in. Please try again.");
}

const view = (state: CheckinState, today: string) => ({ ...checkinStatus(state, today), days: state.days, foods: state.foods ?? {}, lastBox: state.boxes.at(-1) ?? null });

export const getCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { state } = await load(context.userId);
    return view(state, data.today);
  });

/** Check in for today. Safe to repeat: a second tap on the same day changes nothing. */
export const checkIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.extend({ food: z.string().max(40).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!dayOk(data.today)) throw new Error("Your device date looks off. Check its date and time settings.");
    const { supabaseAdmin, settings, state } = await load(context.userId);
    const checked = withCheckin(state, data.today);
    // The snack fed to Lamby is kept with the day, so the streak calendar can show it.
    const fed = data.food ? withSnack(checked ?? state, data.today, data.food) : null;
    const next = fed ?? checked;
    if (!next) return view(state, data.today);
    await save(supabaseAdmin, context.userId, settings, next);
    return view(next, data.today);
  });

/**
 * Open the mystery box earned by 7 straight days. The prize is picked here, on the server, and credited once:
 * the credit is keyed by the day the box was earned, so a double tap or a retry can never pay twice.
 */
export const openMysteryBox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    if (!dayOk(data.today)) throw new Error("Your device date looks off. Check its date and time settings.");
    const { supabaseAdmin, settings, state } = await load(context.userId);
    const earned = boxEarnedOn(state);
    if (!earned) throw new Error("No mystery box yet. Check in 7 days in a row to earn one.");
    const { randomInt } = await import("node:crypto");
    const amount = pickPrize(randomInt(0, 1_000_000) / 1_000_000);
    const { error } = await supabaseAdmin.rpc("credit_gems", {
      _user: context.userId,
      _amount: amount,
      _reason: "Mystery box (7-day check-in streak)",
      _ref: `streakbox:${context.userId}:${earned}` as unknown as string,
    });
    const dup = Boolean(error && /duplicate|gem_ledger_ref_uniq/i.test(error.message));
    if (error && !dup) throw new Error("Couldn't open the box. Nothing was lost, please try again.");
    // A duplicate means this box was already paid: close it without paying again.
    const prior = state.boxes.find((b) => b.date === earned);
    const next: CheckinState = { ...state, claimed: earned, boxes: prior ? state.boxes : [...state.boxes, { date: earned, amount }].slice(-5) };
    await save(supabaseAdmin, context.userId, settings, next);
    return { ...view(next, data.today), amount: dup ? (prior?.amount ?? null) : amount, already: dup };
  });

/** Test helper: forget today's check-in (only today's day, for the signed-in user) so Feed Lamby can be tried again. */
export const resetTodayCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    if (!dayOk(data.today)) throw new Error("Your device date looks off.");
    const { supabaseAdmin, settings, state } = await load(context.userId);
    await save(supabaseAdmin, context.userId, settings, { ...state, days: state.days.filter((d) => d !== data.today) });
    return view({ ...state, days: state.days.filter((d) => d !== data.today) }, data.today);
  });
