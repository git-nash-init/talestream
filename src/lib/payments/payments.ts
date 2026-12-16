/**
 * Premium orders (server only). Premium is only ever granted by settlePayment(), and only after Easebuzz
 * itself confirms the order over a server-to-server call. What arrives at the return address or the webhook
 * is never trusted: it just says which order to look up.
 */
import { randomBytes } from "node:crypto";
import type { ResultSetHeader } from "mysql2/promise";
import { exec, isDbConfigured, query, queryOne, tx } from "@/lib/db/pool";
import type { ViewerDTO } from "@/lib/db/types";
import { createPaymentPage, lookUpPayment, paymentsEnabled } from "./easebuzz";
import type { Plan } from "./plans";

export type PaymentStatus = "created" | "failed" | "paid";

const FAILED = new Set(["failure", "failed", "bounced", "dropped", "usercancelled"]);

export const isTxnId = (v: unknown): v is string => typeof v === "string" && /^TS[0-9a-f]{24}$/.test(v);

/** Easebuzz wants a plain name; names in other scripts fall back to a neutral one. */
const plainName = (name: string) => name.replace(/[^A-Za-z .]/g, "").replace(/\s+/g, " ").trim().slice(0, 50) || "Viewer";

/** Saves the order, then returns the Easebuzz page to send the buyer to. */
export async function startPayment(viewer: ViewerDTO & { email: string }, plan: Plan, phone: string, origin: string): Promise<string> {
  const txnid = `TS${randomBytes(12).toString("hex")}`;
  const amount = plan.price.toFixed(2);
  await exec("INSERT INTO payments (txnid, user_id, plan, months, amount, created_at) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())", [
    txnid,
    viewer.id,
    plan.id,
    plan.months,
    amount,
  ]);
  return createPaymentPage({
    txnid,
    amount,
    product: `TaleStream Premium ${plan.name}`,
    name: plainName(viewer.name),
    email: viewer.email,
    phone,
    returnUrl: `${origin}/api/payments/easebuzz/return`,
  });
}

/**
 * Looks the order up at Easebuzz and records the outcome. Safe to call any number of times, also at once:
 * the paid time is added only by the call that moves the row to 'paid'. A failed order can still become paid,
 * because banks sometimes confirm late. Null for an unknown order; throws when Easebuzz can't be reached.
 */
export async function settlePayment(txnid: string): Promise<PaymentStatus | null> {
  const p = await queryOne<{ user_id: number; months: number; amount: string; status: PaymentStatus }>(
    "SELECT user_id, months, amount, status FROM payments WHERE txnid = ?",
    [txnid],
  );
  if (!p) return null;
  if (p.status === "paid") return "paid";

  const g = await lookUpPayment(txnid);
  if (g?.status !== "success") {
    const status = g && FAILED.has(g.status.toLowerCase()) ? "failed" : p.status;
    await exec("UPDATE payments SET status = ?, gateway_status = ?, checked_at = UTC_TIMESTAMP() WHERE txnid = ? AND status <> 'paid'", [
      status,
      g?.status ?? null,
      txnid,
    ]);
    return status;
  }
  if (Math.round(g.amount * 100) !== Math.round(Number(p.amount) * 100)) {
    console.error(`[payments] ${txnid}: Easebuzz reports ${g.amount}, the order was ${p.amount}. Premium not granted.`);
    await exec("UPDATE payments SET gateway_status = 'amount mismatch', checked_at = UTC_TIMESTAMP() WHERE txnid = ?", [txnid]);
    return p.status;
  }

  await tx(async (c) => {
    const [claimed] = await c.execute<ResultSetHeader>(
      `UPDATE payments SET status = 'paid', gateway_status = 'success', easebuzz_id = ?, paid_at = UTC_TIMESTAMP(), checked_at = UTC_TIMESTAMP()
        WHERE txnid = ? AND status <> 'paid'`,
      [g.easebuzzId, txnid],
    );
    if (claimed.affectedRows !== 1) return;
    // time left on an earlier purchase is kept: the new months go on the end
    await c.execute(
      "UPDATE users SET premium_until = DATE_ADD(GREATEST(COALESCE(premium_until, UTC_TIMESTAMP()), UTC_TIMESTAMP()), INTERVAL ? MONTH) WHERE id = ?",
      [p.months, p.user_id],
    );
  });
  return "paid";
}

/** True when the order was placed by this viewer. */
export async function ownsPayment(userId: number, txnid: string): Promise<boolean> {
  return (await queryOne("SELECT id FROM payments WHERE txnid = ? AND user_id = ?", [txnid, userId])) !== null;
}

/**
 * Catches people who paid but closed the page before returning to the site: the last day's unpaid orders are
 * looked up again, less often as they get older, so nobody depends on the webhook being set up.
 */
async function checkOpenPayments() {
  const rows = await query<{ txnid: string }>(
    `SELECT txnid FROM payments
      WHERE status <> 'paid' AND created_at BETWEEN UTC_TIMESTAMP() - INTERVAL 1 DAY AND UTC_TIMESTAMP() - INTERVAL 3 MINUTE
        AND (checked_at IS NULL OR TIMESTAMPDIFF(MINUTE, checked_at, UTC_TIMESTAMP()) >= LEAST(60, TIMESTAMPDIFF(MINUTE, created_at, UTC_TIMESTAMP()) / 4))
      ORDER BY checked_at LIMIT 20`,
  );
  for (const r of rows) {
    await settlePayment(r.txnid).catch((e) => console.error(`[payments] recheck of ${r.txnid}: ${e instanceof Error ? e.message : "unknown"}`));
  }
}

const g = globalThis as unknown as { __tsPayTimer?: ReturnType<typeof setInterval> };

export function watchOpenPayments() {
  if (g.__tsPayTimer || !isDbConfigured || !paymentsEnabled()) return;
  const run = () => void checkOpenPayments().catch((e) => console.error(`[payments] recheck failed: ${e instanceof Error ? e.message : "unknown"}`));
  g.__tsPayTimer = setInterval(run, 3 * 60_000);
  g.__tsPayTimer.unref();
  run();
}
