/**
 * Admin accounts (server only): email + bcrypt password, rate-limited via login_attempts.
 * Call these from Server Functions; they set/clear the ts_admin cookie through cookies().
 */
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { exec, isDbConfigured, queryOne, tx } from "@/lib/db/pool";
import type { RowDataPacket } from "mysql2/promise";
import { safeEqual } from "./crypto";
import { clientIp } from "./request";
import { endSessionCookie, startSessionCookie } from "./session";

const BCRYPT_COST = 12;
const MAX_FAILURES = 8;
const WINDOW_MIN = 15;
const MIN_PASSWORD = 10;

type Result = { ok: true } | { ok: false; error: string };

const GENERIC_LOGIN_ERROR = "Invalid email or password.";
const TOO_MANY = "Too many attempts. Please wait 15 minutes and try again.";
const UNAVAILABLE = "Sign-in is temporarily unavailable. Please try again later.";

function logErr(where: string, e: unknown) {
  const code = (e as { code?: string })?.code;
  console.error(`[admin-auth] ${where} failed${code ? ` (${code})` : ""}`);
}

function normEmail(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const e = email.trim().toLowerCase();
  if (e.length < 3 || e.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}

function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== "string") return "Password is required.";
  if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  // bcrypt only uses the first 72 bytes.
  if (Buffer.byteLength(pw, "utf8") > 72) return "Password must be at most 72 bytes.";
  return null;
}

// Used to equalise timing when the email does not exist.
let dummyHash: Promise<string> | null = null;
function getDummyHash() {
  if (!dummyHash) dummyHash = bcrypt.hash("timing-equaliser-not-a-password", BCRYPT_COST);
  return dummyHash;
}

async function recentFailures(ip: string, scope: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM login_attempts
      WHERE ip = ? AND scope = ? AND created_at > (NOW() - INTERVAL ${WINDOW_MIN} MINUTE)`,
    [ip, scope],
  );
  return Number(row?.n ?? 0);
}

async function recordFailure(ip: string, scope: string) {
  try {
    await exec(`INSERT INTO login_attempts (ip, scope) VALUES (?, ?)`, [ip, scope]);
    exec(`DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY) LIMIT 500`).catch(() => {});
  } catch (e) {
    logErr("record attempt", e);
  }
}

export async function hasAnyAdmin(): Promise<boolean> {
  if (!isDbConfigured) return false;
  try {
    const row = await queryOne<{ id: number }>(`SELECT id FROM admins LIMIT 1`);
    return Boolean(row);
  } catch (e) {
    logErr("admin check", e);
    // Fail closed for setup: claim an admin exists so /admin/setup stays locked.
    return true;
  }
}

export async function loginAdmin(email: string, password: string, ip: string): Promise<Result> {
  if (!isDbConfigured) return { ok: false, error: UNAVAILABLE };
  const addr = (ip || "unknown").slice(0, 64);
  try {
    if ((await recentFailures(addr, "admin")) >= MAX_FAILURES) return { ok: false, error: TOO_MANY };

    const e = normEmail(email);
    const pw = typeof password === "string" ? password : "";
    const row =
      e && pw && Buffer.byteLength(pw, "utf8") <= 72
        ? await queryOne<{ id: number; password_hash: string }>(
            `SELECT id, password_hash FROM admins WHERE email = ? LIMIT 1`,
            [e],
          )
        : null;

    let ok = false;
    if (row) {
      ok = await bcrypt.compare(pw, row.password_hash);
    } else {
      await bcrypt.compare(pw || "x", await getDummyHash()); // same cost, result ignored
    }

    if (!ok || !row) {
      await recordFailure(addr, "admin");
      return { ok: false, error: GENERIC_LOGIN_ERROR };
    }

    const adminId = Number(row.id);
    await startSessionCookie("admin", adminId);
    await exec(`UPDATE admins SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?`, [adminId]);
    exec(`DELETE FROM login_attempts WHERE ip = ? AND scope = 'admin'`, [addr]).catch(() => {});
    exec(
      `INSERT INTO audit_log (actor_type, actor_id, action, target) VALUES ('admin', ?, 'admin.login', NULL)`,
      [adminId],
    ).catch(() => {});
    return { ok: true };
  } catch (err) {
    logErr("login", err);
    return { ok: false, error: UNAVAILABLE };
  }
}

/**
 * One-time bootstrap: creates the first (owner) admin when none exists and the supplied
 * token matches SETUP_TOKEN (constant-time). Signs the new admin in on success.
 */
export async function createFirstAdmin(setupToken: string, email: string, password: string): Promise<Result> {
  const expected = process.env.SETUP_TOKEN ?? "";
  if (!isDbConfigured || expected.length < 16) return { ok: false, error: "Setup is not available." };

  let ip = "unknown";
  try {
    ip = clientIp(await headers());
  } catch {
    /* outside a request */
  }

  try {
    if ((await recentFailures(ip, "setup")) >= MAX_FAILURES) return { ok: false, error: TOO_MANY };

    if (typeof setupToken !== "string" || !safeEqual(setupToken, expected)) {
      await recordFailure(ip, "setup");
      return { ok: false, error: "Setup is not available." };
    }

    const e = normEmail(email);
    if (!e) return { ok: false, error: "Enter a valid email address." };
    const problem = passwordProblem(password);
    if (problem) return { ok: false, error: problem };

    const hash = await bcrypt.hash(password, BCRYPT_COST);

    const newId = await tx(async (c) => {
      // Serialise concurrent setup attempts.
      const [lock] = await c.query<RowDataPacket[]>(`SELECT GET_LOCK('talestream_admin_setup', 5) AS l`);
      if (Number(lock[0]?.l) !== 1) return null;
      try {
        const [rows] = await c.query<RowDataPacket[]>(`SELECT id FROM admins LIMIT 1`);
        if (rows.length > 0) return null;
        const [res] = await c.execute(
          `INSERT INTO admins (email, password_hash, role) VALUES (?, ?, 'owner')`,
          [e, hash],
        );
        return Number((res as { insertId: number }).insertId);
      } finally {
        await c.query(`SELECT RELEASE_LOCK('talestream_admin_setup')`);
      }
    });

    if (!newId) return { ok: false, error: "Setup is not available." };

    exec(
      `INSERT INTO audit_log (actor_type, actor_id, action, target) VALUES ('admin', ?, 'admin.setup', NULL)`,
      [newId],
    ).catch(() => {});
    await startSessionCookie("admin", newId);
    return { ok: true };
  } catch (err) {
    logErr("setup", err);
    return { ok: false, error: "Setup failed. Please try again later." };
  }
}

export async function logoutAdmin(): Promise<void> {
  await endSessionCookie("admin");
}
