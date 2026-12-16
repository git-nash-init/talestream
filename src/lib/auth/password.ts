/** Password hashing and login throttling shared by admin and viewer sign-in (server only). */
import bcrypt from "bcryptjs";
import { exec, queryOne } from "@/lib/db/pool";

const BCRYPT_COST = 12;
const WINDOW_MIN = 15;
export const MIN_PASSWORD = 10;

export function normEmail(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const e = email.trim().toLowerCase();
  if (e.length < 3 || e.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== "string") return "Password is required.";
  if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  // bcrypt only uses the first 72 bytes.
  if (Buffer.byteLength(pw, "utf8") > 72) return "Password must be at most 72 bytes.";
  return null;
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);

// Used to equalise timing when the email does not exist.
let dummyHash: Promise<string> | null = null;

/** Compares against `hash`; with no hash it spends the same time and returns false. */
export async function checkPassword(pw: string, hash: string | null): Promise<boolean> {
  if (hash && pw && Buffer.byteLength(pw, "utf8") <= 72) return bcrypt.compare(pw, hash);
  dummyHash ??= hashPassword("timing-equaliser-not-a-password");
  await bcrypt.compare(pw.slice(0, 72) || "x", await dummyHash);
  return false;
}

/** Attempts recorded for `ip` (or another key of up to 64 characters) in the last 15 minutes. */
export async function recentFailures(ip: string, scope: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM login_attempts
      WHERE ip = ? AND scope = ? AND created_at > (NOW() - INTERVAL ${WINDOW_MIN} MINUTE)`,
    [ip, scope],
  );
  return Number(row?.n ?? 0);
}

export async function recordFailure(ip: string, scope: string) {
  try {
    await exec(`INSERT INTO login_attempts (ip, scope) VALUES (?, ?)`, [ip, scope]);
    exec(`DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY) LIMIT 500`).catch(() => {});
  } catch (e) {
    const code = (e as { code?: string })?.code;
    console.error(`[auth] record attempt failed${code ? ` (${code})` : ""}`);
  }
}
