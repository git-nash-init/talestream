import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap cookie-presence redirects only. Real authorization happens in server code
 * (getViewer / requireAdmin); a present-but-invalid cookie passes here and is rejected there.
 * Cookie names mirror src/lib/auth/cookies.ts (kept literal so this file stays dependency-free).
 */
const VIEWER_COOKIE = "ts_session";
const ADMIN_COOKIE = "ts_admin";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/my-profile" || pathname.startsWith("/my-profile/")) {
    if (!request.cookies.has(VIEWER_COOKIE)) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const open =
      pathname === "/admin/login" ||
      pathname.startsWith("/admin/login/") ||
      pathname === "/admin/setup" ||
      pathname.startsWith("/admin/setup/");
    if (!open && !request.cookies.has(ADMIN_COOKIE)) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/my-profile", "/my-profile/:path*", "/admin", "/admin/:path*"],
};
