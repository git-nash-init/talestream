import { json, rateLimit } from "@/lib/auth/request";
import { isTxnId, settlePayment } from "@/lib/payments/payments";

const MAX_BYTES = 64 * 1024;

/** The order id from a form or JSON body, at the top level or inside `data`. */
function orderId(body: string): unknown {
  try {
    const b = JSON.parse(body);
    return b?.txnid ?? b?.data?.txnid;
  } catch {
    const f = new URLSearchParams(body);
    const nested = f.get("data");
    return f.get("txnid") ?? (nested?.startsWith("{") ? orderId(nested) : null);
  }
}

/**
 * POST /api/payments/easebuzz/webhook : Easebuzz reports that an order changed. Only the order id is read;
 * settlePayment() asks Easebuzz for the truth, so a forged call can't unlock anything.
 */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return json({ error: "Too large" }, 413);
  const id = orderId((await req.text()).slice(0, MAX_BYTES));
  // answered with 200 so Easebuzz doesn't keep resending something that isn't ours
  if (!isTxnId(id)) return json({ ok: true, ignored: true });
  if (!rateLimit(`pay-hook:${id}`, 20, 10 * 60_000)) return json({ error: "Too many requests" }, 429);
  try {
    await settlePayment(id);
    return json({ ok: true });
  } catch (e) {
    console.error(`[payments] webhook for ${id}: ${e instanceof Error ? e.message : "unknown"}`);
    return json({ error: "Try again later" }, 503);
  }
}
