/**
 * Verifies an App Store (StoreKit 2) signed transaction without any Apple key:
 * the JWS carries its certificate chain (x5c), which must end at the pinned
 * Apple Root CA - G3, and the JWS signature must verify with the leaf key.
 * Pure WebCrypto so it runs in the Worker runtime.
 */
export const APPLE_ROOT_G3_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";

type Der = { tag: number; start: number; hdr: number; end: number };

function readDer(b: Uint8Array, pos: number): Der {
  const tag = b[pos];
  let len = b[pos + 1];
  let hdr = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[pos + 2 + i];
    hdr = 2 + n;
  }
  if (pos + hdr + len > b.length) throw new Error("Bad certificate");
  return { tag, start: pos, hdr, end: pos + hdr + len };
}
const children = (b: Uint8Array, d: Der): Der[] => {
  const out: Der[] = [];
  let p = d.start + d.hdr;
  while (p < d.end) {
    const c = readDer(b, p);
    out.push(c);
    p = c.end;
  }
  return out;
};
const slice = (b: Uint8Array, d: Der) => b.slice(d.start, d.end);
const body = (b: Uint8Array, d: Der) => b.slice(d.start + d.hdr, d.end);

export function b64urlToBytes(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64ToBytes = b64urlToBytes;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const oidHex = (b: Uint8Array, d: Der) => hex(body(b, d).buffer.slice(0) as ArrayBuffer);

const SIG_HASH: Record<string, string> = {
  "2a8648ce3d040302": "SHA-256", // ecdsa-with-SHA256
  "2a8648ce3d040303": "SHA-384", // ecdsa-with-SHA384
};
const CURVE: Record<string, string> = {
  "2a8648ce3d030107": "P-256",
  "2b81040022": "P-384",
};

/** ECDSA DER signature -> fixed-size r||s as WebCrypto expects. */
function derSigToRaw(sig: Uint8Array, size: number) {
  const seq = readDer(sig, 0);
  const [r, s] = children(sig, seq);
  const fit = (d: Der) => {
    let v = body(sig, d);
    while (v.length > size && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(size);
    out.set(v, size - v.length);
    return out;
  };
  const out = new Uint8Array(size * 2);
  out.set(fit(r), 0);
  out.set(fit(s), size);
  return out;
}

type Cert = { tbs: Uint8Array; spki: Uint8Array; curve: string; sigHash: string; sig: Uint8Array; raw: Uint8Array };

function parseCert(raw: Uint8Array): Cert {
  const cert = readDer(raw, 0);
  const [tbs, sigAlg, sigBits] = children(raw, cert);
  const tbsKids = children(raw, tbs);
  const off = tbsKids[0].tag === 0xa0 ? 1 : 0;
  const spkiD = tbsKids[off + 5];
  const spki = slice(raw, spkiD);
  const alg = children(raw, children(raw, spkiD)[0]);
  const curve = CURVE[oidHex(raw, alg[1])];
  const sigHash = SIG_HASH[oidHex(raw, children(raw, sigAlg)[0])];
  if (!curve || !sigHash) throw new Error("Unsupported certificate");
  return { tbs: slice(raw, tbs), spki, curve, sigHash, sig: body(raw, sigBits).slice(1), raw };
}

const importKey = (c: Cert) => crypto.subtle.importKey("spki", c.spki as BufferSource, { name: "ECDSA", namedCurve: c.curve }, false, ["verify"]);

async function certSignedBy(child: Cert, parent: Cert) {
  const size = parent.curve === "P-384" ? 48 : 32;
  return crypto.subtle.verify({ name: "ECDSA", hash: child.sigHash }, await importKey(parent), derSigToRaw(child.sig, size) as BufferSource, child.tbs as BufferSource);
}

const contains = (hay: Uint8Array, needle: number[]) => {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
};
// Apple marker extensions: 1.2.840.113635.100.6.11.1 (leaf), 1.2.840.113635.100.6.2.1 (intermediate)
const LEAF_OID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x0b, 0x01];
const INTERMEDIATE_OID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x02, 0x01];

export type AppleTransaction = {
  transactionId: string;
  originalTransactionId?: string;
  bundleId: string;
  productId: string;
  type?: string;
  environment?: string;
  appAccountToken?: string;
  revocationDate?: number;
  quantity?: number;
};

/** Verify the JWS chain and signature, then return its payload. Throws on anything unexpected. */
export async function verifyAppleJws(jws: string, rootSha256 = APPLE_ROOT_G3_SHA256): Promise<AppleTransaction> {
  const parts = jws.split(".");
  if (parts.length !== 3) throw new Error("Invalid purchase record");
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0]))) as { alg?: string; x5c?: string[] };
  if (header.alg !== "ES256" || !header.x5c || header.x5c.length !== 3) throw new Error("Invalid purchase record");
  const [leafRaw, midRaw, rootRaw] = header.x5c.map(b64ToBytes);
  if (hex(await crypto.subtle.digest("SHA-256", rootRaw)) !== rootSha256) throw new Error("Purchase record is not from Apple");
  const leaf = parseCert(leafRaw);
  const mid = parseCert(midRaw);
  const root = parseCert(rootRaw);
  if (!contains(leafRaw, LEAF_OID) || !contains(midRaw, INTERMEDIATE_OID)) throw new Error("Purchase record is not from Apple");
  if (!(await certSignedBy(mid, root)) || !(await certSignedBy(leaf, mid))) throw new Error("Purchase record is not from Apple");
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    await importKey(leaf),
    b64urlToBytes(parts[2]) as BufferSource,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new Error("Purchase record is not from Apple");
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))) as AppleTransaction;
}
