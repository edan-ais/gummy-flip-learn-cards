// Server-side APNs sender for StudyLamb. INERT until configured: with no
// APNS_PRIVATE_KEY in the environment every send reports { configured: false }
// and does nothing. No pushes can go out by accident.
//
// Required env (set only when the Apple key is approved and minted):
//   APNS_PRIVATE_KEY   base64 of the .p8 for a key scoped to the StudyLamb topic
//   APNS_KEY_ID        the key's ID in the Apple Developer portal
//   APNS_TEAM_ID       Apple team (3V93J8DSX9)
//   APNS_TOPIC         com.waiwiser.studylamb
//   APNS_PRODUCTION    "true" for TestFlight/App Store (production APNs)
//   APNS_ALLOWED_USER_IDS  comma-separated user ids, or "*" for everyone.
//                          FAIL CLOSED: unset or empty means NOBODY can be
//                          sent to. Set it to the tester's id for isolated
//                          closed-app verification; switch to "*" only after
//                          rollout is confirmed.
//
// Tokens live in profiles.settings.pushTokens - the app's existing settings-JSON
// store, so no schema change or migration is needed.
import http2 from "node:http2";

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function apnsConfig() {
  const key = process.env.APNS_PRIVATE_KEY;
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  const topic = process.env.APNS_TOPIC ?? "com.waiwiser.studylamb";
  const production = process.env.APNS_PRODUCTION !== "false";
  if (!key || !keyId || !teamId) return null;
  return { key: Buffer.from(key, "base64"), keyId, teamId, topic, production };
}

async function apnsJwt(cfg: NonNullable<ReturnType<typeof apnsConfig>>): Promise<string> {
  const header = b64url(JSON.stringify({ alg: "ES256", kid: cfg.keyId }));
  const claims = b64url(JSON.stringify({ iss: cfg.teamId, iat: Math.floor(Date.now() / 1000) }));
  const key = await crypto.subtle.importKey("pkcs8", cfg.key, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(`${header}.${claims}`));
  // APNs wants the raw r||s signature; Node webcrypto returns it raw for ECDSA.
  return `${header}.${claims}.${Buffer.from(sig).toString("base64url")}`;
}

async function postToApns(cfg: NonNullable<ReturnType<typeof apnsConfig>>, jwt: string, token: string, title: string, body: string): Promise<string> {
  const host = cfg.production ? "https://api.push.apple.com" : "https://api.sandbox.push.apple.com";
  const client = http2.connect(host);
  try {
    return await new Promise((resolve, reject) => {
      let status = 0;
      const req = client.request({
        ":method": "POST",
        ":path": `/3/device/${token}`,
        authorization: `bearer ${jwt}`,
        "apns-topic": cfg.topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
      });
      let data = "";
      req.on("response", (headers) => { status = Number(headers[":status"] ?? 0); });
      req.on("data", (c) => { data += c; });
      req.on("end", () => resolve(`${status} ${data}`.trim()));
      req.on("error", reject);
      req.end(JSON.stringify({ aps: { alert: { title, body }, sound: "default" } }));
    });
  } finally {
    client.close();
  }
}

type TokenRow = { token: string; platform: string; updatedAt: string };

type Settings = Record<string, unknown> & { pushTokens?: TokenRow[] };

export type PushResult = { configured: boolean; sent: number; failed: number; detail?: string };

/** Is this user inside the isolation allowlist? FAILS CLOSED: unset or empty means no. Exported for tests. */
export function allowedByList(env: string | undefined, userId: string): boolean {
  const list = (env ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!list.length) return false;
  return list.includes("*") || list.includes(userId);
}

/** Send one notification to every registered device of a user. Never throws. */
export async function sendPushToUser(userId: string, title: string, body: string): Promise<PushResult> {
  const cfg = apnsConfig();
  if (!cfg) return { configured: false, sent: 0, failed: 0 };
  if (!allowedByList(process.env.APNS_ALLOWED_USER_IDS, userId)) {
    return { configured: true, sent: 0, failed: 0, detail: "blocked by allowlist" };
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin.from("profiles").select("settings").eq("id", userId).maybeSingle();
    const settings = (prof?.settings ?? {}) as Settings;
    const tokens = Array.isArray(settings.pushTokens) ? settings.pushTokens : [];
    if (!tokens.length) return { configured: true, sent: 0, failed: 0 };
    const jwt = await apnsJwt(cfg);
    let sent = 0, failed = 0;
    const details: string[] = [];
    for (const t of tokens.slice(0, 20)) {
      try {
        const r = await postToApns(cfg, jwt, t.token, title, body);
        if (r.startsWith("200")) sent++;
        else {
          failed++;
          details.push(r.slice(0, 120));
          // Token is dead: APNs says Unregistered/BadDeviceToken. Remove it.
          if (r.includes("Unregistered") || r.includes("BadDeviceToken")) {
            const remaining = tokens.filter((x) => x.token !== t.token);
            await supabaseAdmin.from("profiles").upsert({ id: userId, settings: { ...settings, pushTokens: remaining } });
          }
        }
      } catch (e) {
        failed++;
        details.push(e instanceof Error ? e.message.slice(0, 120) : "send failed");
      }
    }
    return { configured: true, sent, failed, detail: details.join("; ") || undefined };
  } catch (e) {
    return { configured: true, sent: 0, failed: 1, detail: e instanceof Error ? e.message.slice(0, 120) : "send failed" };
  }
}
