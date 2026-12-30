import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { PRIMARY_ORIGIN, hublAction } from "./hubl";

const GENERIC = { ok: true, message: "If that email can use StudyLamb, a message is on its way." };

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function requestIp() {
  const req = getRequest();
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Fail closed: true only when both email and IP are under their hourly limits. */
async function allowed(admin: any, email: string, ip: string) {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const keys = [`e:${await sha(email)}`, `ip:${await sha(ip)}`];
  const limits = [3, 10];
  for (let i = 0; i < 2; i++) {
    const { count, error } = await admin.from("auth_mail_throttle").select("id", { count: "exact", head: true }).eq("key", keys[i]).gte("created_at", since);
    if (error || (count ?? 0) >= limits[i]) {
      console.error("studylamb auth mail throttled", i === 0 ? "email" : "ip", error ? "lookup_error" : "limit");
      return false;
    }
  }
  const { error } = await admin.from("auth_mail_throttle").insert(keys.map((key) => ({ key })));
  return !error;
}

// Customer email links always use the production domain, regardless of the request host.
const linkFor = (hash: string, type: string) =>
  `${PRIMARY_ORIGIN}/auth/confirm?token_hash=${encodeURIComponent(hash)}&type=${type}`;

const Email = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export const studySignUp = createServerFn({ method: "POST" })
  .inputValidator((d) => Email.extend({ password: z.string().min(6).max(200), age: z.number().int().min(13).max(999) }).parse(d))
  .handler(async ({ data }) => {
    const ip = requestIp();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      // Creating the account never waits on the email throttle (accounts are auto-approved, the email is only a welcome note).
      // A loose per-IP cap on account creation only stops mass sign-ups.
      const since = new Date(Date.now() - 3600_000).toISOString();
      const ipKey = `su:${await sha(ip)}`;
      const { count } = await supabaseAdmin.from("auth_mail_throttle").select("id", { count: "exact", head: true }).eq("key", ipKey).gte("created_at", since);
      if ((count ?? 0) >= 40) return GENERIC;
      await supabaseAdmin.from("auth_mail_throttle").insert({ key: ipKey });
      const created = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { age: data.age } });
      if (created.error) {
        console.error("studylamb signup create failed", created.error.message);
        return GENERIC;
      }
      if (!(await allowed(supabaseAdmin, data.email, ip))) return GENERIC;
      const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: data.email });
      const hash = link.data?.properties?.hashed_token;
      if (link.error || !hash) return GENERIC;
      await hublAction("render_and_send_email", { template_name: "studylamb_auth_signup", to: data.email, variables: { action_url: linkFor(hash, "magiclink") } });
    } catch (e) {
      console.error("studylamb signup mail failed", e instanceof Error ? e.message : "unknown");
    }
    return GENERIC;
  });

export const studyPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d) => Email.parse(d))
  .handler(async ({ data }) => {
    const ip = requestIp();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      if (!(await allowed(supabaseAdmin, data.email, ip))) return GENERIC;
      const link = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email: data.email });
      const hash = link.data?.properties?.hashed_token;
      if (link.error || !hash) return GENERIC;
      await hublAction("render_and_send_email", { template_name: "studylamb_auth_recovery", to: data.email, variables: { action_url: linkFor(hash, "recovery") } });
    } catch (e) {
      console.error("studylamb reset mail failed", e instanceof Error ? e.message : "unknown");
    }
    return GENERIC;
  });
