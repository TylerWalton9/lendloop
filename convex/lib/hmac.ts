export const SIGNATURE_PREFIX = "v1=";
export const MAX_SKEW_SECONDS = 300;

export class SignatureError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "SignatureError";
  }
}

export function canonicalString(timestamp: string, rawBody: string): string {
  return `${timestamp}.${rawBody}`;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function signPayload(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const mac = await hmacHex(secret, canonicalString(timestamp, rawBody));
  return `${SIGNATURE_PREFIX}${mac}`;
}

function safeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function verifySignature(args: {
  secret: string;
  timestamp: string;
  rawBody: string;
  signature: string;
  nowSeconds?: number;
}): Promise<void> {
  if (!/^\d+$/.test(args.timestamp)) throw new SignatureError();
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(args.timestamp)) > MAX_SKEW_SECONDS) throw new SignatureError();
  const expected = await signPayload(args.secret, args.timestamp, args.rawBody);
  if (!safeEqual(expected, args.signature.trim())) throw new SignatureError();
}
