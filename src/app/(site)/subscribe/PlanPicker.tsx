"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import SubscribeBackdrop from "@/components/SubscribeBackdrop";
import { PLANS, type Plan } from "@/lib/payments/plans";
import { useViewer } from "@/lib/useViewer";
import { checkoutAction, type CheckoutState } from "./actions";

const base = PLANS[0].price;
const saving = (p: Plan) => Math.round((1 - p.price / p.months / base) * 100);
const perMonth = (p: Plan) => Math.round(p.price / p.months);

const POINTS = [
  "Every paid episode opens. The first episodes of each show stay free for everyone.",
  "Your place in each episode follows you across devices when you sign in.",
];

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export default function PlanPicker({ enabled }: { enabled: boolean }) {
  const { viewer } = useViewer();
  const [selected, setSelected] = useState("quarterly");
  const [phone, setPhone] = useState("");
  // wrapped in a client function so a press before the page is ready is held, not posted natively (see LoginCard)
  const [state, action, pending] = useActionState<CheckoutState, FormData>((prev, fd) => checkoutAction(prev, fd), null);
  useEffect(() => {
    if (state?.ok) window.location.assign(state.url);
  }, [state]);

  const plan = PLANS.find((p) => p.id === selected) ?? PLANS[0];
  const busy = pending || state?.ok === true;

  return (
    <div className="relative isolate overflow-hidden">
      <SubscribeBackdrop />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:px-8 md:py-16 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-14">
        <header className="fade-up">
          <h1 className="font-display text-[clamp(2.25rem,6vw,4rem)] font-semibold leading-[1.03] tracking-[-0.025em]">
            Every episode, <br className="hidden sm:block" />
            nothing locked
          </h1>
          <p className="mt-4 max-w-[34rem] text-[17px] leading-relaxed text-fg/85">
            Premium opens the episodes after the free ones, so a story you started on the way home is still there when you get in.
          </p>
          <ul className="mt-6 max-w-[34rem] space-y-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[15px] leading-relaxed">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[var(--accent-ink)]">
                  <Check size={12} strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <p className="mt-5 max-w-[34rem] text-[14px] leading-relaxed text-fg/75">Not built yet: downloads for watching offline.</p>
        </header>

        <section className="glass-strong fade-up p-4 sm:p-6" style={{ animationDelay: "90ms" }} aria-label="Plans">
          <div role="radiogroup" aria-label="Choose a plan" className="divide-y divide-[var(--border)]">
            {PLANS.map((p) => {
              const active = selected === p.id;
              const s = saving(p);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelected(p.id)}
                  className={`flex min-h-[72px] w-full items-center gap-4 px-3 py-3 text-left transition-colors duration-200 first:rounded-t-[var(--r-md)] last:rounded-b-[var(--r-md)] ${
                    active ? "bg-[var(--glass-hover)]" : "[@media(hover:hover)]:hover:bg-[var(--surface)]"
                  }`}
                >
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition-colors duration-200 ${active ? "border-accent bg-accent text-[var(--accent-ink)]" : "border-fg/30"}`}>
                    <Check size={13} strokeWidth={3} className={`transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-[14px] text-muted">{s > 0 ? `${s}% less than paying monthly` : "Pay month by month"}</span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="font-display block text-2xl font-semibold leading-none">₹{p.price}</span>
                    <span className="mt-1 block text-[13px] text-muted">{p.per}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 px-1 text-[14px] tabular-nums text-muted">
            ₹{plan.price} once, about ₹{perMonth(plan)} a month. It doesn&apos;t renew by itself, so you&apos;re only charged when you buy.
          </p>

          {!enabled ? (
            <p className="mt-4 rounded-[var(--r-md)] bg-[var(--surface)] p-4 text-[15px]">Buying Premium isn&apos;t switched on yet.</p>
          ) : viewer?.isSubscriber && !viewer.premiumUntil ? (
            <p className="mt-4 rounded-[var(--r-md)] bg-[var(--surface)] p-4 text-[15px]">You already have Premium, with no end date.</p>
          ) : !viewer ? (
            <Link href="/login?next=%2Fsubscribe" className="btn btn-primary mt-4 w-full !min-h-14 text-base">
              Sign in to buy
            </Link>
          ) : (
            <form action={action} className="mt-5">
              <input type="hidden" name="plan" value={plan.id} />
              {viewer.premiumUntil && (
                <p className="mb-4 px-1 text-[14px] text-muted">You have Premium until {longDate(viewer.premiumUntil)}. New time is added after that.</p>
              )}
              <label htmlFor="pay-phone" className="block text-sm font-medium">
                Mobile number
              </label>
              <input
                id="pay-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={16}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby="pay-phone-hint"
                className="glass-input mt-2 block h-12 w-full px-4 text-base"
              />
              <p id="pay-phone-hint" className="mt-1.5 text-[13px] text-muted">
                Easebuzz needs it for the payment. We don&apos;t keep it.
              </p>
              {state && !state.ok && (
                <p role="alert" className="mt-3 text-[14px] font-medium">
                  {state.error}
                </p>
              )}
              <button type="submit" disabled={busy} className="btn btn-primary mt-4 w-full !min-h-14 text-base">
                {busy ? "Opening the payment page…" : `Pay ₹${plan.price}`}
              </button>
              <p className="mt-3 px-1 text-center text-[13px] leading-relaxed text-muted">You pay on Easebuzz&apos;s own page, then come back here.</p>
            </form>
          )}
          <p className="mt-2 text-center text-[13px] text-muted">
            <Link href="/" className="underline decoration-fg/30 underline-offset-4">
              Keep browsing for free
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
