/**
 * Post-login redirect validation. Pure, safe to import on client and server.
 *
 * Only same-site relative paths are allowed: rejects absolute URLs, protocol-relative
 * ("//evil.com"), backslash tricks ("/\\evil.com"), control characters, and loops back
 * into the auth endpoints.
 */
export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string" || raw.length > 512) return fallback;
  let value = raw;
  try {
    // A single decode: values arrive URL-encoded from query strings.
    if (/%[0-9a-f]{2}/i.test(value)) value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  if (/^\/(login|auth|api|admin\/login|admin\/setup)(\/|\?|#|$)/i.test(value)) return fallback;
  // Final guard: it must resolve to the same origin as a dummy base.
  try {
    const u = new URL(value, "http://same.invalid");
    if (u.origin !== "http://same.invalid") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
