import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ShowCardBody } from "./ShowCard";
import Rail from "./SeeAll/Rail";
import type { Show } from "@/lib/types";

type RankedShow = Show & { coverUrl?: string | null };

/** Ranked row: a large outlined numeral tucked behind each poster. */
export default function Top10Row({
  title,
  shows,
  subtitle,
  seeAllHref,
}: {
  title: string;
  shows: RankedShow[];
  subtitle?: string;
  seeAllHref?: string;
}) {
  if (!shows.length) return null;
  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 sm:py-5 lg:px-10" aria-label={title}>
      <div className="mb-1 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {seeAllHref && (
          <Link href={seeAllHref} className="-mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-fg">
            See all <ArrowRight size={15} />
          </Link>
        )}
      </div>
      <Rail label={title} gap="gap-1 sm:gap-2">
        {shows.map((s, i) => (
          <Link
            key={s.slug}
            href={`/show/${s.slug}`}
            className="group fade-up flex shrink-0 snap-start items-end rounded-[var(--r-md)] pt-3"
            style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
          >
            <span className="sr-only">Number {i + 1}: </span>
            <span aria-hidden className="ts-numeral -mr-5 pb-1 text-[9.5rem] sm:-mr-7 sm:text-[11.5rem]">
              {i + 1}
            </span>
            <div className="relative z-10 w-[7.25rem] sm:w-36 lg:w-40">
              <ShowCardBody show={s} />
            </div>
          </Link>
        ))}
      </Rail>
    </section>
  );
}
