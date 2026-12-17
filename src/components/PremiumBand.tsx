import Link from "next/link";
import { PLANS } from "@/lib/payments/plans";

const cheapest = PLANS.reduce((a, b) => (b.price < a.price ? b : a));

/** A ticket across the page: what Premium is, what it costs, where to buy it. */
export default function PremiumBand() {
  return (
    <section aria-label="Premium" className="mx-auto w-full max-w-[1600px] px-4 pt-14 sm:px-6 md:pt-20 lg:px-10">
      <div className="ticket on-marigold flex flex-col max-md:![mask:none] md:flex-row md:[--n:16px] md:[--stub:22rem]">
        <div className="flex-1 px-5 py-8 md:px-10 md:py-12">
          <h2 className="text-[clamp(2rem,4vw,3.5rem)] leading-[1.02]">A ticket to every locked episode</h2>
          <p className="mt-3 max-w-[46ch] leading-relaxed">Pay once and watch every show until your time runs out. Nothing renews by itself.</p>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-6 border-dashed border-ink/50 px-5 py-6 max-md:border-t-2 md:w-[var(--stub)] md:flex-col md:items-start md:justify-center md:border-l-2 md:px-10">
          <p>
            <span className="font-display block text-[clamp(2.25rem,4vw,3.5rem)] leading-none">₹{cheapest.price}</span>
            <span className="mt-1 block text-[15px]">{cheapest.per}</span>
          </p>
          <Link href="/pricing" className="btn btn-primary !min-h-13 !px-6">
            See plans
          </Link>
        </div>
      </div>
    </section>
  );
}
