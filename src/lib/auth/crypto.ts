import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** URL-safe base64 without padding. */
export function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Random opaque token, 32 bytes of entropy by default. */
export function randomToken(bytes = 32): string {
  return b64url(randomBytes(bytes));
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function sha256B64url(value: string): string {
  return b64url(createHash("sha256").update(value, "ascii").digest());
}

export function hmacB64url(secret: string, value: string): string {
  return b64url(createHmac("sha256", secret).update(value, "utf8").digest());
}

/**
 * Constant-time string comparison. Both sides are hashed first so the comparison
 * time does not depend on either length.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}
