import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/session";
import { isTxnId, ownsPayment, settlePayment } from "@/lib/payments/payments";

export const metadata: Metadata = { title: "Your payment | TaleStream", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function PaymentDonePage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16 md:py-24">
      <div className="glass-strong p-6 sm:p-10">
        <Suspense
          fallback={
            <p role="status" className="text-muted">
              Checking your payment…
            </p>
          }
        >
          <Result {...props} />
        </Suspense>
      </div>
    </main>
  );
}

// The links that follow a change of plan are plain <a>: a full page load picks the new plan up everywhere.
async function Result({ searchParams }: Props) {
  const { order } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) {
    const next = isTxnId(order) ? `/subscribe/done?order=${order}` : "/my-profile";
    return (
      <Message title="Sign in to see your payment" body="Sign in with the account you used to buy Premium.">
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn btn-primary">
          Sign in
        </Link>
      </Message>
    );
  }
  if (!isTxnId(order) || !(await ownsPayment(viewer.id, order))) {
    return (
      <Message title="We can't find that payment" body="It may belong to another account. Your own plan is shown in My Space.">
        <a href="/my-profile" className="btn btn-primary">
          Go to My Space
        </a>
      </Message>
    );
  }

  const status = await settlePayment(order).catch((e) => {
    console.error(`[payments] result page for ${order}: ${e instanceof Error ? e.message : "unknown"}`);
    return "created" as const;
  });

  if (status === "paid") {
    return (
      <Message title="You're on Premium" body="Your payment went through, and every episode is open now.">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="btn btn-primary">
          Start watching
        </a>
        <a href="/my-profile" className="btn btn-ghost">
          My Space
        </a>
      </Message>
    );
  }
  if (status === "failed") {
    return (
      <Message
        title="The payment didn't go through"
        body="Premium wasn't added. If your bank took the money and confirms it within a day, Premium turns on by itself."
      >
        <Link href="/subscribe" className="btn btn-primary">
          Try again
        </Link>
      </Message>
    );
  }
  return (
    <Message
      title="The payment isn't confirmed yet"
      body="If you paid, don't pay again: Premium turns on by itself once your bank confirms it, usually within a few minutes."
    >
      <a href={`/subscribe/done?order=${order}`} className="btn btn-primary">
        Check again
      </a>
      <Link href="/subscribe" className="btn btn-ghost">
        Back to plans
      </Link>
    </Message>
  );
}

function Message({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold leading-tight">{title}</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-muted">{body}</p>
      <div className="mt-7 flex flex-wrap gap-3">{children}</div>
    </>
  );
}
