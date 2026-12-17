import Link from "next/link";
import ShowCard from "./ShowCard";
import Rail from "./SeeAll/Rail";
import type { Show } from "@/lib/types";

type ShelfShow = Show & { coverUrl?: string | null };

/** A titled, swipeable row of posters. Server component; the rail itself is the client part. */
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
    <section className="mx-auto w-full max-w-[1600px] px-4 pt-10 sm:px-6 md:pt-14 lg:px-10" aria-label={title}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="section-title">{title}</h2>
          {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
        </div>
        {seeAllHref && (
          <Link href={seeAllHref} aria-label={`See all: ${title}`} className="text-link inline-flex min-h-11 shrink-0 items-center text-[15px] font-medium">
            See all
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
