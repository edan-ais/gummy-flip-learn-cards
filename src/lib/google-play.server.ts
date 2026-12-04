/**
 * Google Play Developer API access for verifying and consuming in-app purchases.
 * Auth is a service account (secret GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) invited to the Play Console with permission to
 * view financial data and manage orders. Pure WebCrypto and fetch so it runs in the Worker runtime.
 */
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };

const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let bin = "";
  for (const x of bytes) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export function pemToPkcs8(pem: string): Uint8Array {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function loadAccount(): ServiceAccount {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Google Play service account is not configured");
  const sa = JSON.parse(raw) as ServiceAccount;
  if (!sa.client_email || !sa.private_key) throw new Error("Google Play service account is invalid");
  return sa;
}

let cached: { token: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const sa = loadAccount();
  const now = Math.floor(Date.now() / 1000);
  const uri = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: uri, iat: now, exp: now + 3600 }));
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs8(sa.private_key) as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch(uri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error("Google auth failed");
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export type PlayProductPurchase = {
  orderId?: string;
  /** 0 purchased, 1 canceled, 2 pending */
  purchaseState?: number;
  /** 0 yet to be consumed, 1 consumed */
  consumptionState?: number;
  quantity?: number;
  obfuscatedExternalAccountId?: string;
  purchaseTimeMillis?: string;
};

export async function getProductPurchase(packageName: string, productId: string, token: string): Promise<PlayProductPurchase> {
  const res = await fetch(`${API}/${encodeURIComponent(packageName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`, {
    headers: { authorization: `Bearer ${await accessToken()}` },
  });
  if (!res.ok) throw new Error(`Play lookup failed (${res.status})`);
  return (await res.json()) as PlayProductPurchase;
}

/** Consuming also acknowledges the purchase. Safe to repeat: an already consumed token returns an error we ignore upstream. */
export async function consumeProduct(packageName: string, productId: string, token: string): Promise<void> {
  const res = await fetch(`${API}/${encodeURIComponent(packageName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:consume`, {
    method: "POST",
    headers: { authorization: `Bearer ${await accessToken()}` },
  });
  if (!res.ok) throw new Error(`Play consume failed (${res.status})`);
}
