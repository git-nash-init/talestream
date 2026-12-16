"use server";
import { headers } from "next/headers";
import { appOrigin, rateLimit } from "@/lib/auth/request";
import { getViewer } from "@/lib/auth/session";
import { paymentsEnabled } from "@/lib/payments/easebuzz";
import { startPayment } from "@/lib/payments/payments";
import { PLANS } from "@/lib/payments/plans";

export type CheckoutState = { ok: true; url: string } | { ok: false; error: string } | null;

const fail = (error: string): CheckoutState => ({ ok: false, error });

export async function checkoutAction(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  if (!paymentsEnabled()) return fail("Payments aren't switched on yet.");

  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first, so Premium is added to your account.");
  const { email } = viewer;
  if (!email) return fail("Your account has no email address, which the payment needs. Create an account with an email instead.");
  if (viewer.isSubscriber && !viewer.premiumUntil) return fail("You already have Premium, with no end date.");

  const plan = PLANS.find((p) => p.id === fd.get("plan"));
  if (!plan) return fail("Choose a plan.");
  const phone = String(fd.get("phone") ?? "")
    .replace(/[\s-]/g, "")
    .replace(/^(\+?91|0)(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) return fail("Enter a 10-digit Indian mobile number.");
  if (!rateLimit(`pay:${viewer.id}`, 10, 10 * 60_000)) return fail("Too many tries. Please wait a few minutes.");

  try {
    const origin = appOrigin(new Request("http://localhost", { headers: await headers() }));
    return { ok: true, url: await startPayment({ ...viewer, email }, plan, phone, origin) };
  } catch (e) {
    console.error(`[payments] checkout failed: ${e instanceof Error ? e.message : "unknown"}`);
    return fail("We couldn't open the payment page, and nothing was charged. Please try again.");
  }
}
