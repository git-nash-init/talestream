/** Request helpers for route handlers (server only). */

/** The public origin of the app: APP_URL when set, else derived from the request. */
export function appOrigin(req?: Request): string {
  const env = process.env.APP_URL;
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      /* fall through */
    }
  }
  if (req) {
    const h = req.headers;
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = (h.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")).split(",")[0].trim();
    if (host) return `${proto}://${host.split(",")[0].trim()}`;
    return new URL(req.url).origin;
  }
  return "http://localhost:3000";
}

/**
 * CSRF guard for state-changing requests: the Origin header must match our own origin.
 * When a browser omits Origin, fall back to Sec-Fetch-Site; otherwise reject.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) {
    if (origin === "null") return false;
    const allowed = new Set([appOrigin(req)]);
    try {
      allowed.add(new URL(req.url).origin);
    } catch {
      /* ignore */
    }
    return allowed.has(origin);
  }
  return req.headers.get("sec-fetch-site") === "same-origin";
}

/** Best-effort client IP (Hostinger sits behind a proxy). Never trusted for anything but rate limits. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    // The last hop was appended by the nearest proxy and cannot be forged by the client.
    if (parts.length) return parts[parts.length - 1].slice(0, 64);
  }
  return "unknown";
}

/** Read a small JSON body with a hard size cap. Returns null for invalid/oversized bodies. */
export async function readJson<T = unknown>(req: Request, maxBytes = 4096): Promise<T | null> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) return null;
  try {
    const text = await req.text();
    if (text.length > maxBytes) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function json(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

/**
 * Tiny in-memory fixed-window rate limiter (per process). Good enough for light limits
 * such as public search; login limits use the login_attempts table instead.
 */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
    if (buckets.size > 5000) buckets.clear();
  }
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  b.n += 1;
  return b.n <= max;
}
