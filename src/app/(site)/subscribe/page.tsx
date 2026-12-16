"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import SubscribeBackdrop from "@/components/SubscribeBackdrop";

type Plan = { id: string; name: string; price: number; months: number; per: string };

// Planned prices. Nothing is charged: payments are not connected yet.
const PLANS: Plan[] = [
  { id: "monthly", name: "Monthly", price: 149, months: 1, per: "every month" },
  { id: "quarterly", name: "Quarterly", price: 349, months: 3, per: "every 3 months" },
  { id: "yearly", name: "Yearly", price: 999, months: 12, per: "every year" },
];
const base = PLANS[0].price;
const saving = (p: Plan) => Math.round((1 - p.price / p.months / base) * 100);
const perMonth = (p: Plan) => Math.round(p.price / p.months);

const POINTS = [
  "Every paid episode opens. The first episodes of each show stay free for everyone.",
  "Your place in each episode follows you across devices when you sign in with Google.",
];

export default function SubscribePage() {
  const [selected, setSelected] = useState("quarterly");
  const [toast, setToast] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const plan = PLANS.find((p) => p.id === selected) ?? PLANS[0];

  // Placeholder only: no payment handling exists yet.
  const startTrial = () => {
    clearTimeout(timer.current);
    setToast(true);
    timer.current = setTimeout(() => setToast(false), 3200);
  };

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
          <p className="mt-5 max-w-[34rem] text-[14px] leading-relaxed text-fg/75">Not built yet: downloads for offline listening.</p>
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
            {plan.name}: ₹{plan.price} {plan.per}, about ₹{perMonth(plan)} a month.
          </p>

          <button type="button" onClick={startTrial} className="btn btn-primary mt-4 w-full !min-h-14 text-base">
            Start free trial
          </button>
          <p className="mt-3 px-1 text-center text-[13px] leading-relaxed text-muted">
            Payments aren&apos;t connected yet, so this button doesn&apos;t charge or sign you up for anything. The prices are the plan, not a final offer.
          </p>
          <p className="mt-2 text-center text-[13px] text-muted">
            <Link href="/" className="underline decoration-fg/30 underline-offset-4">
              Keep browsing for free
            </Link>
          </p>
        </section>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 bottom-28 z-[110] flex justify-center px-4 transition-[opacity,transform] duration-300 md:bottom-8 ${
          toast ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <div className="glass-strong !rounded-full px-5 py-3 text-sm font-medium">Payments aren&apos;t connected yet</div>
      </div>
    </div>
  );
}
