import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { CONSENT_VERSION } from "./consent";
import { LINK_HOURS, readConsent, signConsent } from "./consent-token";
import { PRIMARY_ORIGIN, hublAction } from "./hubl";

// HUBLMail templates (org HUB). Their source is in supabase/functions/studylamb-auth-links/core.mjs.
const ASK_TEMPLATE = "studylamb_parent_consent";
const DONE_TEMPLATE = "studylamb_parent_consent_done";

const ParentEmail = z.string().trim().toLowerCase().email().max(254);

const secret = () => {
  const s = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("consent_secret_missing");
  return s;
};

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function send(template: string, to: string, variables: Record<string, string>) {
  const r = await hublAction<{ success?: boolean }>("render_and_send_email", { template_name: template, to, variables });
  if (r.success !== true) throw new Error("mail_not_accepted");
}

/** Step 1, from the child's device: only the parent's email comes in, and only a hash of it is kept (to limit repeats). */
export const requestParentConsent = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ parentEmail: ParentEmail, age: z.number().int().min(1).max(12) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const req = getRequest();
      const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const since = new Date(Date.now() - 3600_000).toISOString();
      const keys = [`pc:${await sha(data.parentEmail)}`, `pcip:${await sha(ip)}`];
      const limits = [3, 10];
      for (let i = 0; i < 2; i++) {
        const { count, error } = await supabaseAdmin.from("auth_mail_throttle").select("id", { count: "exact", head: true }).eq("key", keys[i]).gte("created_at", since);
        if (error || (count ?? 0) >= limits[i]) return { ok: false };
      }
      if ((await supabaseAdmin.from("auth_mail_throttle").insert(keys.map((key) => ({ key })))).error) return { ok: false };
      const token = await signConsent({ email: data.parentEmail, age: data.age, exp: Date.now() + LINK_HOURS * 3600_000 }, secret());
      // The token sits after "#", so it is never sent to web server logs.
      await send(ASK_TEMPLATE, data.parentEmail, { action_url: `${PRIMARY_ORIGIN}/parent-consent#${token}` });
      return { ok: true };
    } catch (e) {
      console.error("studylamb parent consent mail failed", e instanceof Error ? e.message : "unknown");
      return { ok: false };
    }
  });

/** Step 2, from the parent's emailed link: the account is created here, never earlier. */
export const giveParentConsent = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().max(1000), password: z.string().min(6).max(200), childName: z.string().trim().max(60), consent: z.literal(true) }).parse(d))
  .handler(async ({ data }) => {
    const req = await readConsent(data.token, secret());
    if (!req) return { ok: false as const, reason: "link" as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const created = await supabaseAdmin.auth.admin.createUser({
      email: req.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.childName, age: req.age, parent_consent_at: new Date().toISOString(), parent_consent_version: CONSENT_VERSION },
    });
    if (created.error) {
      console.error("studylamb consent create failed", created.error.message);
      return { ok: false as const, reason: /already|registered|exists/i.test(created.error.message) ? ("exists" as const) : ("error" as const) };
    }
    // Follow-up notice to the parent with how to take consent back.
    await send(DONE_TEMPLATE, req.email, { action_url: `${PRIMARY_ORIGIN}/auth` }).catch(() => console.error("studylamb consent confirmation not sent"));
    return { ok: true as const, email: req.email };
  });
