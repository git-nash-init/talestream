/**
 * Session handling (server only). Raw 32-byte tokens live only in the httpOnly cookie;
 * the database stores sha256(token) in `sessions.token_hash`.
 *
 * getViewer/getAdmin read cookies(), so callers must be dynamic (inside <Suspense>,
 * a Route Handler or a Server Function), never inside "use cache".
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { exec, isDbConfigured, queryOne } from "@/lib/db/pool";
import type { AdminDTO, ViewerDTO } from "@/lib/db/types";
import { randomToken, sha256Hex } from "./crypto";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_DAYS,
  VIEWER_COOKIE,
  VIEWER_SESSION_DAYS,
  expiredCookieOptions,
  looksLikeToken,
  sessionCookieOptions,
} from "./cookies";

type Kind = "viewer" | "admin";

function logErr(where: string, e: unknown) {
  const code = (e as { code?: string })?.code;
  console.error(`[auth] ${where} failed${code ? ` (${code})` : ""}`);
}

/** Look up a viewer by raw session token. */
export async function viewerFromToken(token: string | undefined | null): Promise<ViewerDTO | null> {
  if (!isDbConfigured || !looksLikeToken(token)) return null;
  try {
    const row = await queryOne<{
      id: number;
      name: string;
      email: string | null;
      avatar_url: string | null;
      is_subscriber: number;
      premium_until: Date | null;
    }>(
      // A viewer whose Google-verified email belongs to an admin watches everything for free.
      // Emails typed at password sign-up are unverified, so they never count here.
      `SELECT u.id, u.name, u.email, u.avatar_url,
              (u.is_subscriber = 1 OR COALESCE(u.premium_until > UTC_TIMESTAMP(), 0) OR (u.google_sub IS NOT NULL AND u.email IS NOT NULL AND EXISTS (SELECT 1 FROM admins a WHERE a.email = LOWER(u.email)))) AS is_subscriber,
              IF(u.is_subscriber = 0 AND u.premium_until > UTC_TIMESTAMP(), u.premium_until, NULL) AS premium_until
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.user_id IS NOT NULL AND s.expires_at > UTC_TIMESTAMP()
        LIMIT 1`,
      [sha256Hex(token)],
    );
    if (!row) return null;
    return {
      id: Number(row.id),
      name: row.name,
      email: row.email ?? null,
      avatarUrl: row.avatar_url ?? null,
      isSubscriber: Boolean(Number(row.is_subscriber)),
      premiumUntil: row.premium_until ? new Date(row.premium_until).toISOString() : null,
    };
  } catch (e) {
    logErr("viewer lookup", e);
    return null;
  }
}

/** Look up an admin by raw session token. */
export async function adminFromToken(token: string | undefined | null): Promise<AdminDTO | null> {
  if (!isDbConfigured || !looksLikeToken(token)) return null;
  try {
    const row = await queryOne<{ id: number; email: string; role: "owner" | "editor" }>(
      `SELECT a.id, a.email, a.role
         FROM sessions s JOIN admins a ON a.id = s.admin_id
        WHERE s.token_hash = ? AND s.admin_id IS NOT NULL AND s.expires_at > UTC_TIMESTAMP()
        LIMIT 1`,
      [sha256Hex(token)],
    );
    if (!row) return null;
    return { id: Number(row.id), email: row.email, role: row.role === "owner" ? "owner" : "editor" };
  } catch (e) {
    logErr("admin lookup", e);
    return null;
  }
}

/** Current signed-in viewer, or null. Deduplicated per request. */
export const getViewer = cache(async (): Promise<ViewerDTO | null> => {
  const jar = await cookies();
  return viewerFromToken(jar.get(VIEWER_COOKIE)?.value);
});

/** Current signed-in admin, or null. Deduplicated per request. */
export const getAdmin = cache(async (): Promise<AdminDTO | null> => {
  const jar = await cookies();
  return adminFromToken(jar.get(ADMIN_COOKIE)?.value);
});

/** Returns the admin or redirects to /admin/login. Call at the top of every admin page/action. */
export async function requireAdmin(): Promise<AdminDTO> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/**
 * Create a session row and return the raw token (to be placed in a cookie by the caller).
 * Also prunes a few expired rows opportunistically.
 */
export async function createSession(kind: Kind, id: number): Promise<{ token: string; maxAge: number }> {
  const token = randomToken(32);
  const days = kind === "admin" ? ADMIN_SESSION_DAYS : VIEWER_SESSION_DAYS;
  await exec(
    `INSERT INTO sessions (token_hash, user_id, admin_id, expires_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY))`,
    [sha256Hex(token), kind === "viewer" ? id : null, kind === "admin" ? id : null, days],
  );
  exec(`DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP() LIMIT 200`).catch(() => {});
  return { token, maxAge: sessionCookieOptions(kind).maxAge };
}

/** Delete the session row for a raw token (no-op for malformed tokens). */
export async function destroySessionToken(token: string | undefined | null): Promise<void> {
  if (!isDbConfigured || !looksLikeToken(token)) return;
  try {
    await exec(`DELETE FROM sessions WHERE token_hash = ?`, [sha256Hex(token)]);
  } catch (e) {
    logErr("session delete", e);
  }
}

/**
 * Server Function / Route Handler helper: start a session and set its cookie through cookies().
 * Any previous session in the same cookie is revoked (session fixation guard).
 */
export async function startSessionCookie(kind: Kind, id: number): Promise<void> {
  const jar = await cookies();
  const name = kind === "admin" ? ADMIN_COOKIE : VIEWER_COOKIE;
  await destroySessionToken(jar.get(name)?.value);
  const { token } = await createSession(kind, id);
  jar.set(name, token, sessionCookieOptions(kind));
}

/** Server Function / Route Handler helper: revoke the session and clear its cookie. */
export async function endSessionCookie(kind: Kind): Promise<void> {
  const jar = await cookies();
  const name = kind === "admin" ? ADMIN_COOKIE : VIEWER_COOKIE;
  await destroySessionToken(jar.get(name)?.value);
  jar.set(name, "", expiredCookieOptions());
}
