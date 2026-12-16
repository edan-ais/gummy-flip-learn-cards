import { createFileRoute } from "@tanstack/react-router";

/**
 * Guarded BrainBucks top-up for ONE account (Mackenzie Hubbell), approved by Edan on Dec 12.
 * Fail-closed: no FAMILY_TOPUP_SECRET in the environment or a wrong bearer = 401. The recipient is fixed
 * in code, never read from the request. Each call needs a unique ref, so a retry never credits twice.
 */
const RECIPIENT_ID = "0e3fab81-6c96-4e5e-86b4-7e7b9824738c";
const RECIPIENT_EMAIL = "machubbell@gmail.com";
const MAX_PER_CALL = 100;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const Route = createFileRoute("/api/family-topup")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env.FAMILY_TOPUP_SECRET;
        if (!secret || (request.headers.get("authorization") ?? "") !== `Bearer ${secret}`) return json({ ok: false }, 401);
        let body: { amount?: unknown; ref?: unknown } = {};
        try {
          body = await request.json();
        } catch {
          return json({ ok: false, error: "bad json" }, 400);
        }
        const amount = Number(body.amount);
        const ref = typeof body.ref === "string" ? body.ref.trim() : "";
        if (!Number.isInteger(amount) || amount < 1 || amount > MAX_PER_CALL) return json({ ok: false, error: "amount must be 1-100" }, 400);
        if (!/^[A-Za-z0-9:_-]{6,64}$/.test(ref)) return json({ ok: false, error: "ref required" }, 400);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.auth.admin.getUserById(RECIPIENT_ID);
        if (data.user?.email?.toLowerCase() !== RECIPIENT_EMAIL) return json({ ok: false, error: "recipient mismatch" }, 409);
        const { error } = await supabaseAdmin.rpc("credit_gems", {
          _user: RECIPIENT_ID,
          _amount: amount,
          _reason: "Family top-up",
          _ref: `family-topup:${ref}` as unknown as string,
        });
        if (error && !/duplicate|gem_ledger_ref_uniq/i.test(error.message)) return json({ ok: false, error: "credit failed" }, 500);
        const { data: w } = await supabaseAdmin.from("gem_wallets").select("balance").eq("user_id", RECIPIENT_ID).maybeSingle();
        return json({ ok: true, credited: !error, balance: w?.balance ?? null });
      },
    },
  },
});
