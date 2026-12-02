import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

interface StatePayload {
  nonce: string;
  expiresAt: number;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createOAuthState(secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ nonce: randomBytes(18).toString("base64url"), expiresAt: now + 10 * 60_000 } satisfies StatePayload)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyOAuthState(state: string, secret: string, now = Date.now()): StatePayload {
  const [payload, signature] = state.split(".");
  if (!payload || !signature) throw new Error("Invalid OAuth state");
  const expected = sign(payload, secret);
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) throw new Error("Invalid OAuth state signature");
  const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as StatePayload;
  if (!parsed.nonce || !parsed.expiresAt || parsed.expiresAt < now) throw new Error("Expired OAuth state");
  return parsed;
}
