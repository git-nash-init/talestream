/**
 * Email + password accounts for viewers (server only). Rate-limited through login_attempts.
 * Call from Server Functions: success sets the ts_session cookie.
 *
 * The email is NOT verified (the site sends no mail), so nothing may be granted because of it:
 * see viewerFromToken, where only a Google-verified email earns the admin perk.
 */
import { headers } from "next/headers";
import { exec, isDbConfigured, queryOne } from "@/lib/db/pool";
import { checkPassword, hashPassword, normEmail, passwordProblem, recentFailures, recordFailure } from "./password";
import { sha256Hex } from "./crypto";
import { clientIp } from "./request";
import { startSessionCookie } from "./session";

export type AuthResult = { ok: true } | { ok: false; error: string };

const MAX_FAILURES_PER_IP = 15;
const MAX_FAILURES_PER_EMAIL = 15;
const MAX_SIGNUPS_PER_IP = 10;

const WRONG = "That email or password is not right.";
const TOO_MANY = "Too many attempts. Please wait 15 minutes and try again.";
const UNAVAILABLE = "Sign-in is temporarily unavailable. Please try again later.";
const TAKEN = "An account with this email already exists. Sign in instead.";

function logErr(where: string, e: unknown) {
  const code = (e as { code?: string })?.code;
  console.error(`[viewer-auth] ${where} failed${code ? ` (${code})` : ""}`);
}

/** login_attempts.ip holds 64 characters: a hash keeps long emails within it and out of the table. */
const emailKey = (email: string) => sha256Hex(`viewer:${email}`);

export async function loginViewer(rawEmail: string, password: string): Promise<AuthResult> {
  if (!isDbConfigured) return { ok: false, error: UNAVAILABLE };
  const email = normEmail(rawEmail);
  if (!email || !password) return { ok: false, error: "Enter your email and password." };
  try {
    const ip = clientIp(await headers());
    const key = emailKey(email);
    const [byIp, byEmail] = await Promise.all([recentFailures(ip, "viewer"), recentFailures(key, "viewer-email")]);
    if (byIp >= MAX_FAILURES_PER_IP || byEmail >= MAX_FAILURES_PER_EMAIL) return { ok: false, error: TOO_MANY };

    const row = await queryOne<{ id: number; password_hash: string | null }>(
      `SELECT id, password_hash FROM users WHERE login_email = ? LIMIT 1`,
      [email],
    );
    if (!(await checkPassword(password, row?.password_hash ?? null)) || !row) {
      await Promise.all([recordFailure(ip, "viewer"), recordFailure(key, "viewer-email")]);
      return { ok: false, error: WRONG };
    }

    const id = Number(row.id);
    await startSessionCookie("viewer", id);
    await exec(`UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?`, [id]);
    exec(`DELETE FROM login_attempts WHERE ip = ? AND scope = 'viewer-email'`, [key]).catch(() => {});
    return { ok: true };
  } catch (e) {
    logErr("login", e);
    return { ok: false, error: UNAVAILABLE };
  }
}

export async function registerViewer(rawName: string, rawEmail: string, password: string): Promise<AuthResult> {
  if (!isDbConfigured) return { ok: false, error: UNAVAILABLE };
  const name = rawName.replace(/\s+/g, " ").trim();
  if (!name || name.length > 120) return { ok: false, error: "Enter your name." };
  const email = normEmail(rawEmail);
  if (!email) return { ok: false, error: "Enter a valid email address." };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };
  try {
    const ip = clientIp(await headers());
    if ((await recentFailures(ip, "signup")) >= MAX_SIGNUPS_PER_IP) return { ok: false, error: TOO_MANY };
    await recordFailure(ip, "signup"); // counts every attempt, so the "already exists" answer can't be used to probe emails

    const taken = await queryOne<{ id: number }>(`SELECT id FROM users WHERE login_email = ? LIMIT 1`, [email]);
    if (taken) return { ok: false, error: TAKEN };

    const hash = await hashPassword(password);
    const res = await exec(
      `INSERT INTO users (email, login_email, password_hash, name, last_login_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [email, email, hash, name],
    );
    await startSessionCookie("viewer", Number(res.insertId));
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string })?.code === "ER_DUP_ENTRY") return { ok: false, error: TAKEN };
    logErr("sign-up", e);
    return { ok: false, error: UNAVAILABLE };
  }
}
