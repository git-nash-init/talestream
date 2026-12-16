import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ShowCard from "./ShowCard";
import Rail from "./SeeAll/Rail";
import type { Show } from "@/lib/types";

type ShelfShow = Show & { coverUrl?: string | null };

/** A titled, swipeable row of poster cards. Server component; the rail itself is the client part. */
export default function Shelf({
  title,
  subtitle,
  shows,
  ranked = false,
  seeAllHref,
}: {
  title: string;
  subtitle?: string;
  shows: ShelfShow[];
  ranked?: boolean;
  seeAllHref?: string;
}) {
  if (!shows.length) return null;
  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 sm:py-5 lg:px-10" aria-label={title}>
      <div className="mb-2 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {seeAllHref && (
          <Link
            href={seeAllHref}
            className="group/see -mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-fg"
          >
            See all
            <ArrowRight size={15} className="transition-transform duration-300 group-hover/see:translate-x-0.5" />
          </Link>
        )}
      </div>
      <Rail label={title}>
        {shows.map((s, i) => (
          <ShowCard key={s.slug} show={s} rank={ranked ? i + 1 : undefined} />
        ))}
      </Rail>
    </section>
  );
}
