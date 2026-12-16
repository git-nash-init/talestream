/** Cookie names and options shared by session code, route handlers and proxy.ts. */

export const VIEWER_COOKIE = "ts_session";
export const ADMIN_COOKIE = "ts_admin";
export const OAUTH_COOKIE = "ts_oauth";

export const VIEWER_SESSION_DAYS = 30;
export const ADMIN_SESSION_DAYS = 7;

const DAY = 24 * 60 * 60;

export const isProd = process.env.NODE_ENV === "production";

export interface CookieOpts {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}

export function sessionCookieOptions(kind: "viewer" | "admin"): CookieOpts {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: (kind === "admin" ? ADMIN_SESSION_DAYS : VIEWER_SESSION_DAYS) * DAY,
  };
}

export function expiredCookieOptions(path = "/"): CookieOpts {
  return { httpOnly: true, secure: isProd, sameSite: "lax", path, maxAge: 0 };
}

/** Session tokens are 32 random bytes as base64url (43 chars). Reject anything else cheaply. */
export function looksLikeToken(v: string | undefined | null): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
}
