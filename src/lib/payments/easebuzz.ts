/**
 * Easebuzz calls (server only). Follows their official Node kit:
 *   https://github.com/easebuzz/paywitheasebuzz-nodejs-lib
 * Never log the parameters of these calls: they hold the key and the buyer's details.
 */
import { createHash } from "node:crypto";

interface Config {
  key: string;
  salt: string;
  pay: string;
  dashboard: string;
}

function config(): Config | null {
  const key = process.env.EASEBUZZ_MERCHANT_KEY?.trim();
  const salt = process.env.EASEBUZZ_SALT?.trim();
  if (!key || !salt) return null;
  const t = process.env.EASEBUZZ_ENV?.trim() === "prod" ? "" : "test";
  return { key, salt, pay: `https://${t}pay.easebuzz.in`, dashboard: `https://${t}dashboard.easebuzz.in` };
}

export const paymentsEnabled = () => config() !== null;

const hash = (parts: string[]) => createHash("sha512").update(parts.join("|")).digest("hex");

async function post(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  const data: unknown = await res.json();
  if (!data || typeof data !== "object") throw new Error(`Easebuzz answered ${res.status} without an object`);
  return data as Record<string, unknown>;
}

export interface Order {
  txnid: string;
  /** rupees with two decimals, e.g. "149.00" */
  amount: string;
  product: string;
  name: string;
  email: string;
  phone: string;
  returnUrl: string;
}

/** Registers the order and returns the address of the Easebuzz page where the buyer pays. */
export async function createPaymentPage(o: Order): Promise<string> {
  const c = config();
  if (!c) throw new Error("Easebuzz is not configured");
  const data = await post(`${c.pay}/payment/initiateLink`, {
    key: c.key,
    txnid: o.txnid,
    amount: o.amount,
    productinfo: o.product,
    firstname: o.name,
    email: o.email,
    phone: o.phone,
    surl: o.returnUrl,
    furl: o.returnUrl,
    // ten empty user-defined fields sit between the email and the salt
    hash: hash([c.key, o.txnid, o.amount, o.product, o.name, o.email, ...Array<string>(10).fill(""), c.salt]),
  });
  if (data.status !== 1 || typeof data.data !== "string" || !data.data) {
    throw new Error(`Easebuzz refused the order: ${String(data.error_desc ?? data.data ?? "no reason given").slice(0, 200)}`);
  }
  return `${c.pay}/pay/${encodeURIComponent(data.data)}`;
}

export interface GatewayPayment {
  status: string;
  amount: number;
  easebuzzId: string | null;
}

/** Asks Easebuzz what happened to an order. Null when it has no record of it. Throws when it can't be reached. */
export async function lookUpPayment(txnid: string): Promise<GatewayPayment | null> {
  const c = config();
  if (!c) throw new Error("Easebuzz is not configured");
  const data = await post(`${c.dashboard}/transaction/v2/retrieve`, { key: c.key, txnid, hash: hash([c.key, txnid, c.salt]) });
  if (data.status !== true) {
    if (data.msg === "Transaction not found.") return null;
    throw new Error(`Easebuzz refused the lookup: ${String(data.error_desc ?? data.msg ?? "no reason given").slice(0, 200)}`);
  }
  // msg is one record, or a list when an order was tried more than once
  const records = (Array.isArray(data.msg) ? data.msg : [data.msg]).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === "object" && (r as Record<string, unknown>).txnid === txnid,
  );
  const r = records.find((x) => x.status === "success") ?? records[records.length - 1];
  if (!r) return null;
  return { status: String(r.status ?? "").slice(0, 40), amount: Number(r.amount), easebuzzId: r.easepayid ? String(r.easepayid).slice(0, 64) : null };
}
