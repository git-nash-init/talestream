"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { ModalShell } from "@/components/ParentalLock";
import { PLANS, type Plan } from "@/lib/payments/plans";
import { useViewer } from "@/lib/useViewer";
import type { ViewerDTO } from "@/lib/db/types";
import { checkoutAction, type CheckoutState } from "./actions";

const base = PLANS[0].price / PLANS[0].months;
const saving = (p: Plan) => Math.round((1 - p.price / p.months / base) * 100);
const perMonth = (p: Plan) => Math.round(p.price / p.months);
const length = (p: Plan) => (p.months === 1 ? "1 month" : `${p.months} months`);
const longDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
/** Sign in, then come straight back with that plan's checkout open. */
const signInFor = (p: Plan) => `/login?next=${encodeURIComponent(`/pricing?buy=${p.id}`)}`;
const FEATURED = "quarterly";

/** The plans as tickets, each with its own Buy button. Buying needs an account, so signed-out viewers sign in first. */
export default function PlanPicker({ enabled }: { enabled: boolean }) {
  const { viewer, loading } = useViewer();
  const params = useSearchParams();
  const [picked, setPicked] = useState<Plan | null>(null);
  const [touched, setTouched] = useState(false);
  // back from sign-in with ?buy=<plan> (or the older ?plan=): that plan's checkout opens once
  // (read on every render: after a client-side redirect from /login the address can arrive after the first one)
  const fromUrl = PLANS.find((p) => p.id === (params.get("buy") ?? params.get("plan"))) ?? null;
  const [wanted, setWanted] = useState<Plan | null>(null);
  if (fromUrl && fromUrl !== wanted) setWanted(fromUrl); // remembered, so it outlives the cleanup below
  useEffect(() => {
    if (fromUrl) window.history.replaceState(null, "", "/pricing"); // a reload doesn't open it again
  }, [fromUrl]);

  const forever = !!viewer?.isSubscriber && !viewer.premiumUntil;
  const canBuy = enabled && !forever;
  const open = picked ?? (!touched && !loading && viewer && canBuy ? wanted : null);
  const choose = (p: Plan | null) => {
    setTouched(true);
    setPicked(p);
  };

  return (
    <div className="mt-10 grid gap-8 md:mt-14 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-14">
      <ul className="grid min-w-0 gap-4" aria-label="Plans">
        {PLANS.map((p) => {
          const s = saving(p);
          const label = `Buy ${length(p)} for ₹${p.price}`;
          return (
            <li key={p.id}>
              <div className={`ticket flex min-h-36 items-stretch max-sm:[--stub:8.5rem] sm:[--stub:13rem] ${p.id === FEATURED ? "on-marigold" : "bg-surface-2"}`}>
                <div className="flex min-w-0 flex-1 flex-col justify-center py-5 pl-4 pr-4 sm:pl-6">
                  <h2 className="font-display text-[clamp(1.5rem,2.8vw,2.25rem)] leading-tight">{length(p)}</h2>
                  <p className="mt-1 text-[15px] tabular-nums text-muted">{s > 0 ? `₹${perMonth(p)} a month, ${s}% less than monthly` : "For a show or two"}</p>
                </div>
                <div className={`flex w-[var(--stub)] shrink-0 flex-col items-center justify-center gap-3 border-l-2 border-dashed px-3 py-5 text-center ${p.id === FEATURED ? "border-ink/50" : "border-line"}`}>
                  <p>
                    <span className="font-display block text-[clamp(1.75rem,3.4vw,2.75rem)] leading-none">₹{p.price}</span>
                    <span className="mt-1.5 block text-[15px] text-muted">paid once</span>
                  </p>
                  {canBuy && !loading && !viewer ? (
                    <Link href={signInFor(p)} aria-label={label} className="btn btn-primary w-full max-w-36 !min-h-11 !px-3">
                      Buy
                    </Link>
                  ) : (
                    <button
                      type="button"
                      aria-label={label}
                      disabled={!canBuy || loading}
                      onClick={() => choose(p)}
                      className="btn btn-primary w-full max-w-36 !min-h-11 !px-3 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Buy
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <AccountPanel viewer={viewer} loading={loading} enabled={enabled} forever={forever} />

      <ModalShell open={!!open && !!viewer} onClose={() => choose(null)} label="Checkout">
        {open && viewer && <Checkout key={open.id} plan={open} viewer={viewer} />}
      </ModalShell>
    </div>
  );
}

/** Who is buying: signed out viewers are asked to sign in here, before they choose. */
function AccountPanel({ viewer, loading, enabled, forever }: { viewer: ViewerDTO | null; loading: boolean; enabled: boolean; forever: boolean }) {
  return (
    <section aria-labelledby="account-title" className="panel p-5 sm:p-7">
      <h2 id="account-title" className="text-lg font-semibold">
        Your account
      </h2>
      {loading ? (
        <div aria-busy="true" className="skeleton mt-4 h-24" />
      ) : !viewer ? (
        <>
          <p className="mt-2 leading-relaxed text-muted">Sign in before you buy, so Premium is added to your account and works on every device you sign in on.</p>
          <Link href={`/login?next=${encodeURIComponent("/pricing")}`} className="btn btn-primary mt-5 w-full !min-h-12">
            Sign in or create an account
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 leading-relaxed">
            Signed in as <span className="font-semibold">{viewer.name}</span>
            {viewer.email && <span className="block break-all text-sm text-muted">{viewer.email}</span>}
          </p>
          <p className="mt-4 border-t border-border pt-4 text-[15px]">
            {forever
              ? "You already have Premium, with no end date."
              : viewer.premiumUntil
                ? `You have Premium until ${longDate(new Date(viewer.premiumUntil))}. A new plan adds its time after that.`
                : "No plan yet. Press Buy on a plan to pay for it."}
          </p>
        </>
      )}
      {!enabled && <p className="mt-4 border-t border-border pt-4 text-[15px]">Buying Premium isn&apos;t switched on yet.</p>}
    </section>
  );
}

/** The checkout sheet: one field Easebuzz needs, then off to its payment page. */
function Checkout({ plan, viewer }: { plan: Plan; viewer: ViewerDTO }) {
  const [phone, setPhone] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // wrapped in a client function so a press before the page is ready is held, not posted natively (see LoginCard)
  const [state, action, pending] = useActionState<CheckoutState, FormData>((prev, fd) => checkoutAction(prev, fd), null);
  useEffect(() => {
    if (state?.ok) window.location.assign(state.url);
  }, [state]);
  useEffect(() => {
    const t = setTimeout(() => field.current?.focus({ preventScroll: true }), 250);
    return () => clearTimeout(t);
  }, []);
  const busy = pending || state?.ok === true;

  return (
    <form action={action}>
      <input type="hidden" name="plan" value={plan.id} />
      <h2 className="pr-10 text-[1.75rem] leading-tight">Premium, {length(plan)}</h2>
      <dl className="mt-4">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-muted">Pay once</dt>
          <dd className="font-display text-[2rem] leading-none">₹{plan.price}</dd>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-border pt-3 text-sm text-muted">
          <dt>Renews by itself</dt>
          <dd className="text-fg">No</dd>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-border pt-3 text-sm text-muted">
          <dt>Added to</dt>
          <dd className="min-w-0 truncate text-fg">{viewer.email ?? viewer.name}</dd>
        </div>
      </dl>
      {viewer.premiumUntil && (
        <p className="mt-4 text-sm text-muted">You have Premium until {longDate(new Date(viewer.premiumUntil))}. This time is added after that.</p>
      )}

      <label htmlFor="pay-phone" className="mt-5 block font-medium">
        Mobile number
      </label>
      <input
        ref={field}
        id="pay-phone"
        name="phone"
        type="tel"
        inputMode="tel"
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
        {busy && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
        {busy ? "Opening the payment page…" : `Pay ₹${plan.price}`}
      </button>
      <p className="mt-3 text-sm leading-relaxed text-muted">You pay on Easebuzz&apos;s own page, then come back here.</p>
    </form>
  );
}
