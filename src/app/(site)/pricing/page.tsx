import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Check, Minus } from "lucide-react";
import SubscribeBackdrop from "@/components/SubscribeBackdrop";
import { paymentsEnabled } from "@/lib/payments/easebuzz";
import { PLANS } from "@/lib/payments/plans";
import PlanPicker from "./PlanPicker";

const cheapest = Math.min(...PLANS.map((p) => p.price));

export const metadata: Metadata = {
  title: "Pricing | TaleStream",
  description: `TaleStream Premium opens every locked episode. Plans start at ₹${cheapest}, paid once, with no automatic renewal.`,
};

const COMPARE: { what: string; free: boolean }[] = [
  { what: "Episodes without a lock", free: true },
  { what: "Episodes marked Premium", free: false },
  { what: "Your place kept on every device you sign in on", free: true },
  { what: "Shows saved to your library", free: true },
];

const STEPS = [
  { title: "Choose a plan", body: "Sign in first, so Premium is added to the right account." },
  { title: "Pay on Easebuzz", body: "The payment happens on Easebuzz's own page. TaleStream never sees your card or bank details." },
  { title: "Start watching", body: "You come back here, and the locked episodes open as soon as the payment is confirmed." },
];

const QUESTIONS = [
  { q: "Will I be charged again?", a: "No. You pay once for the time you choose. When it ends, Premium stops and nothing is taken from your account." },
  { q: "What if I buy again before my plan ends?", a: "The new time is added after the time you already have, so you don't lose any days." },
  { q: "I paid, but the episodes are still locked", a: "Don't pay again. Some banks take a few minutes to confirm, and Premium turns on by itself when they do." },
];

export default function PricingPage() {
  return (
    <>
      <div className="relative isolate overflow-hidden">
        <SubscribeBackdrop />
        <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 sm:px-6 md:pb-20 md:pt-16 lg:px-10">
          <header className="max-w-[40rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,4rem)] font-medium leading-[1.04] tracking-[-0.025em]">A ticket to every locked episode</h1>
            <p className="mt-4 max-w-[34rem] text-[17px] leading-relaxed text-fg/85">
              Pay once and watch every show until your time runs out. Nothing renews by itself.
            </p>
          </header>
          <Suspense fallback={<div className="min-h-[36rem]" />}>
            <Plans />
          </Suspense>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1200px] gap-16 px-4 py-8 sm:px-6 md:gap-20 md:py-12 lg:px-10">
        <section aria-labelledby="compare-title">
          <h2 id="compare-title" className="text-[clamp(1.5rem,2.6vw,2rem)] font-medium">What a plan changes</h2>
          <table className="mt-6 w-full border-collapse text-left text-[15px]">
            <thead>
              <tr className="text-sm text-muted">
                <th scope="col" className="pb-3 font-normal">
                  <span className="sr-only">Feature</span>
                </th>
                <th scope="col" className="w-20 pb-3 text-center font-normal sm:w-40">Free</th>
                <th scope="col" className="w-20 pb-3 text-center font-medium text-fg sm:w-40">Premium</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((r) => (
                <tr key={r.what} className="border-t border-border">
                  <th scope="row" className={`py-4 pr-4 ${r.free ? "font-normal" : "font-medium"}`}>{r.what}</th>
                  <Mark on={r.free} />
                  <Mark on accent={!r.free} />
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="steps-title">
          <h2 id="steps-title" className="text-[clamp(1.5rem,2.6vw,2rem)] font-medium">How paying works</h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-border pt-4">
                <span className="text-sm tabular-nums text-muted">{i + 1}</span>
                <p className="mt-1 font-medium">{s.title}</p>
                <p className="mt-1 max-w-[36ch] text-[15px] leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="questions-title" className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2 id="questions-title" className="text-[clamp(1.5rem,2.6vw,2rem)] font-medium">Before you buy</h2>
            <p className="mt-2 text-[15px] text-muted">
              Something else?{" "}
              <Link href="/contact" className="text-fg underline decoration-fg/30 underline-offset-4">
                Contact us
              </Link>
            </p>
          </div>
          <dl>
            {QUESTIONS.map((x) => (
              <div key={x.q} className="border-t border-border py-5 first:border-t-0 first:pt-0 lg:first:pt-1">
                <dt className="font-medium">{x.q}</dt>
                <dd className="mt-1 max-w-[62ch] text-[15px] leading-relaxed text-muted">{x.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}

function Mark({ on, accent = false }: { on: boolean; accent?: boolean }) {
  const Icon = on ? Check : Minus;
  return (
    <td className="py-4">
      <Icon size={18} strokeWidth={on ? 2 : 1.5} aria-hidden className={`mx-auto ${accent ? "text-accent" : on ? "text-fg" : "text-muted"}`} />
      <span className="sr-only">{on ? "Included" : "Not included"}</span>
    </td>
  );
}

async function Plans() {
  await connection(); // the keys are read when the page is opened, not when the site is built
  return <PlanPicker enabled={paymentsEnabled()} />;
}
