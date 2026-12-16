import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/auth/request";
import { isTxnId } from "@/lib/payments/payments";

/**
 * Easebuzz posts the buyer's browser back here, paid or not. The post comes from another site, so it carries
 * no session cookie; it is turned into a normal page visit, and that page looks the order up.
 */
export async function POST(req: Request) {
  const id = await req.formData().then(
    (f) => f.get("txnid"),
    () => null,
  );
  const url = new URL("/subscribe/done", appOrigin(req));
  if (isTxnId(id)) url.searchParams.set("order", id);
  return NextResponse.redirect(url, 303);
}
