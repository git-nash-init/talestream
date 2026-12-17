"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PLANS, type Plan } from "@/lib/payments/plans";
import { useViewer } from "@/lib/useViewer";
import { checkoutAction, type CheckoutState } from "./actions";

const base = PLANS[0].price / PLANS[0].months;
const saving = (p: Plan) => Math.round((1 - p.price / p.months / base) * 100);
const perMonth = (p: Plan) => Math.round(p.price / p.months);
const length = (p: Plan) => (p.months === 1 ? "1 month" : `${p.months} months`);
const longDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** The plans as tickets, with the checkout beside them. */
export default function PlanPicker({ enabled }: { enabled: boolean }) {
  const { viewer, loading } = useViewer();
  const wanted = useSearchParams().get("plan"); // kept through sign-in
  const [selected, setSelected] = useState(() => PLANS.find((p) => p.id === wanted)?.id ?? "quarterly");
  const [phone, setPhone] = useState("");
  // wrapped in a client function so a press before the page is ready is held, not posted natively (see LoginCard)
  const [state, action, pending] = useActionState<CheckoutState, FormData>((prev, fd) => checkoutAction(prev, fd), null);
  useEffect(() => {
    if (state?.ok) window.location.assign(state.url);
  }, [state]);

  const plan = PLANS.find((p) => p.id === selected) ?? PLANS[0];
  const busy = pending || state?.ok === true;
  const forever = viewer?.isSubscriber && !viewer.premiumUntil;

  return (
    <div className="mt-10 grid gap-8 md:mt-14 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-14">
      <fieldset className="min-w-0">
        <legend className="sr-only">Choose a plan</legend>
        <div className="grid gap-4">
          {PLANS.map((p) => {
            const on = p.id === selected;
            const s = saving(p);
            return (
              <label key={p.id} className="block cursor-pointer rounded-[var(--r-md)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-accent">
                <input type="radio" name="plan-choice" value={p.id} checked={on} onChange={() => setSelected(p.id)} className="sr-only" />
                <span
                  className={`ticket flex min-h-32 items-stretch transition-colors duration-150 max-sm:[--stub:7rem] sm:[--stub:13rem] ${
                    on ? "on-marigold" : "bg-surface-2 [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,var(--fg)_16%,var(--bg))]"
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-4 py-5 pl-4 pr-5 sm:pl-6">
                    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-ink" : "border-line"}`}>
                      {on && <span className="size-2.5 rounded-full bg-accent" />}
                    </span>
                    <span className="min-w-0">
                      <span className="font-display block text-[clamp(1.5rem,2.8vw,2.25rem)] leading-tight">{length(p)}</span>
                      <span className={`mt-1 block text-[15px] tabular-nums text-muted`}>
                        {s > 0 ? `₹${perMonth(p)} a month, ${s}% less than monthly` : "For a show or two"}
                      </span>
                    </span>
                  </span>
                  <span className={`grid w-[var(--stub)] shrink-0 place-content-center border-l-2 border-dashed text-center ${on ? "border-ink/50" : "border-line"}`}>
                    <span className="font-display text-[clamp(1.75rem,3.4vw,2.75rem)] leading-none">₹{p.price}</span>
                    <span className={`mt-1.5 text-[15px] text-muted`}>paid once</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <section aria-label="Checkout" className="panel p-5 sm:p-7">
        <dl>
          <div className="flex items-baseline justify-between gap-4">
            <dt>Premium, {length(plan)}</dt>
            <dd className="font-display text-[2rem] leading-none">₹{plan.price}</dd>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-border pt-3 text-sm text-muted">
            <dt>Renews by itself</dt>
            <dd className="text-fg">No</dd>
          </div>
        </dl>

        {!enabled ? (
          <p className="mt-5 text-[15px]">Buying Premium isn&apos;t switched on yet.</p>
        ) : loading ? (
          <div aria-busy="true" className="skeleton mt-5 h-12" />
        ) : forever ? (
          <p className="mt-5 text-[15px]">You already have Premium, with no end date.</p>
        ) : !viewer ? (
          <>
            <Link href={`/login?next=${encodeURIComponent(`/pricing?plan=${plan.id}`)}`} className="btn btn-primary mt-5 w-full !min-h-12">
              Sign in to buy
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-muted">You need an account, so your ticket works on your phone and your laptop.</p>
          </>
        ) : (
          <form action={action} className="mt-5">
            <input type="hidden" name="plan" value={plan.id} />
            {viewer.premiumUntil && (
              <p className="mb-4 text-sm text-muted">You have Premium until {longDate(new Date(viewer.premiumUntil))}. New time is added after that.</p>
            )}
            <label htmlFor="pay-phone" className="block font-medium">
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
              className="field mt-2 block h-12 w-full px-4 text-base"
            />
            <p id="pay-phone-hint" className="mt-2 text-[13px] text-muted">
              10-digit Indian number. Easebuzz needs it, and we don&apos;t keep it.
            </p>
            {state && !state.ok && (
              <p role="alert" className="mt-3 text-sm font-medium">
                {state.error}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn btn-primary mt-5 w-full !min-h-12 disabled:opacity-70">
              {busy ? "Opening the payment page…" : `Pay ₹${plan.price}`}
            </button>
            <p className="mt-3 text-sm leading-relaxed text-muted">You pay on Easebuzz&apos;s own page, then come back here.</p>
          </form>
        )}
      </section>
    </div>
  );
}
