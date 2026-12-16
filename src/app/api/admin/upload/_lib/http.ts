/** Shared helpers for the MEDIA agent's admin route handlers (private folder: not a route). */
import { unstable_rethrow } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { StorageError } from "@/lib/storage";
import type { AdminDTO } from "@/lib/db/types";

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

/** Mutations must come from our own pages: the Origin host must equal this site's host. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") {
    // Every modern browser sends Origin on fetch POST/PUT/PATCH/DELETE; fall back to Fetch Metadata.
    return req.headers.get("sec-fetch-site") === "same-origin";
  }
  let oHost: string;
  try {
    oHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const hosts = new Set<string>();
  for (const h of [req.headers.get("host"), req.headers.get("x-forwarded-host")]) {
    if (h) hosts.add(h.split(",")[0].trim().toLowerCase());
  }
  if (process.env.APP_URL) {
    try {
      hosts.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch {
      /* ignore bad APP_URL */
    }
  }
  return hosts.has(oHost);
}

export function errorResponse(e: unknown): Response {
  if (e instanceof StorageError) return json({ error: e.message, code: e.code }, e.status);
  if (e instanceof SyntaxError) return json({ error: "Invalid JSON body", code: "bad_json" }, 400);
  const msg = e instanceof Error ? e.message : String(e);
  if (/not configured/i.test(msg)) return json({ error: "The database is not configured", code: "no_db" }, 503);
  console.error("[media api]", e);
  return json({ error: "Something went wrong on the server. Try again.", code: "internal" }, 500);
}

/**
 * requireAdmin() first (it redirects to /admin/login when signed out), then the Origin check for
 * mutations, then the handler. Next.js control-flow errors (redirect) are re-thrown untouched.
 */
export async function adminRoute(
  req: Request,
  opts: { mutate: boolean },
  fn: (admin: AdminDTO) => Promise<Response>,
): Promise<Response> {
  try {
    const admin = await requireAdmin();
    if (opts.mutate && !sameOrigin(req)) {
      await req.body?.cancel().catch(() => {});
      return json({ error: "Cross-site request blocked", code: "bad_origin" }, 403);
    }
    return await fn(admin);
  } catch (e) {
    unstable_rethrow(e);
    return errorResponse(e);
  }
}

/** Small JSON bodies only (protects against huge payloads on the JSON endpoints). */
export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 16 * 1024): Promise<T> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) throw new StorageError("Request body too large", 413, "too_large");
  const text = await req.text();
  if (text.length > maxBytes) throw new StorageError("Request body too large", 413, "too_large");
  const data = JSON.parse(text || "{}");
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new StorageError("Expected a JSON object", 400, "bad_json");
  return data as T;
}
