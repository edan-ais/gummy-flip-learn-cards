/** Signed, expiring consent link. Nothing about the child is saved before the parent says yes: the link carries it. */
export type ConsentRequest = { email: string; age: number; exp: number };

export const LINK_HOURS = 48;

const enc = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const keyFor = (secret: string) =>
  crypto.subtle.importKey("raw", enc.encode(`studylamb-parent-consent:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function signConsent(req: ConsentRequest, secret: string) {
  const body = b64(enc.encode(JSON.stringify(req)));
  const sig = await crypto.subtle.sign("HMAC", await keyFor(secret), enc.encode(body));
  return `${body}.${b64(new Uint8Array(sig))}`;
}

/** null when the link was changed, is malformed or has expired. */
export async function readConsent(token: string, secret: string, now = Date.now()): Promise<ConsentRequest | null> {
  try {
    const [body, sig] = token.split(".");
    if (!body || !sig || !(await crypto.subtle.verify("HMAC", await keyFor(secret), unb64(sig), enc.encode(body)))) return null;
    const req = JSON.parse(new TextDecoder().decode(unb64(body))) as ConsentRequest;
    return typeof req.email === "string" && req.age >= 1 && req.age < 13 && req.exp > now ? req : null;
  } catch {
    return null;
  }
}
