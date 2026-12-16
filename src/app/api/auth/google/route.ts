import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, isProd } from "@/lib/auth/cookies";
import { OAUTH_TTL_SEC, authorizationUrl, googleConfig, newFlow, sealFlow } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/redirect";
import { appOrigin } from "@/lib/auth/request";

/** GET /api/auth/google?next=/path : starts the Google sign-in flow. */
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const cfg = googleConfig();
  if (!cfg) {
    console.error("[auth] Google sign-in is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / SESSION_SECRET)");
    const back = new URL("/login", origin);
    back.searchParams.set("error", "unavailable");
    back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const flow = newFlow(next);
  const res = NextResponse.redirect(authorizationUrl(flow, cfg.clientId, origin), 303);
  res.cookies.set(OAUTH_COOKIE, sealFlow(flow, cfg.secret), {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax", // sent on Google's top-level GET redirect back to us
    path: "/api/auth/google",
    maxAge: OAUTH_TTL_SEC,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
