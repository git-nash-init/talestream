import { NextResponse, type NextRequest } from "next/server";
import { VIEWER_COOKIE, expiredCookieOptions } from "@/lib/auth/cookies";
import { isSameOrigin } from "@/lib/auth/request";
import { destroySessionToken } from "@/lib/auth/session";

/** POST /api/auth/logout : ends the viewer session. Returns {ok:true}. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await destroySessionToken(req.cookies.get(VIEWER_COOKIE)?.value);
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(VIEWER_COOKIE, "", expiredCookieOptions());
  return res;
}
