import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, VIEWER_COOKIE, expiredCookieOptions, sessionCookieOptions } from "@/lib/auth/cookies";
import { safeEqual } from "@/lib/auth/crypto";
import { exchangeCode, googleConfig, unsealFlow, upsertGoogleUser } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/redirect";
import { appOrigin } from "@/lib/auth/request";
import { createSession, destroySessionToken } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/pool";

/** GET /api/auth/google/callback : Google redirects here with ?code&state. */
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const params = req.nextUrl.searchParams;
  const cfg = googleConfig();
  const flow = cfg ? unsealFlow(req.cookies.get(OAUTH_COOKIE)?.value, cfg.secret) : null;
  const next = safeNext(flow?.next);

  const fail = (reason: string) => {
    const url = new URL("/login", origin);
    url.searchParams.set("error", reason);
    if (next !== "/") url.searchParams.set("next", next);
    const res = NextResponse.redirect(url, 303);
    res.cookies.set(OAUTH_COOKIE, "", expiredCookieOptions("/api/auth/google"));
    res.headers.set("Cache-Control", "no-store");
    return res;
  };

  if (!cfg || !isDbConfigured) return fail("unavailable");
  if (params.get("error")) return fail("cancelled"); // e.g. access_denied
  const code = params.get("code");
  const state = params.get("state");
  if (!flow || !code || !state || code.length > 2048 || !safeEqual(state, flow.state)) return fail("expired");

  try {
    const profile = await exchangeCode(code, flow, cfg, origin);
    const userId = await upsertGoogleUser(profile);
    if (!userId) throw new Error("no user id");

    await destroySessionToken(req.cookies.get(VIEWER_COOKIE)?.value);
    const { token } = await createSession("viewer", userId);

    const res = NextResponse.redirect(new URL(next, origin), 303);
    res.cookies.set(VIEWER_COOKIE, token, sessionCookieOptions("viewer"));
    res.cookies.set(OAUTH_COOKIE, "", expiredCookieOptions("/api/auth/google"));
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    console.error(`[auth] Google callback failed: ${e instanceof Error ? e.message : "unknown"}`);
    return fail("signin");
  }
}
