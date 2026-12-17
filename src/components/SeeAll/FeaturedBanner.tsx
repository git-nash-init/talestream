import Link from "next/link";
import { Play } from "lucide-react";
import Poster from "../Poster";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

/** One lead title on a hoarding: its picture to the left edge, the words on flat red (Originals). */
export default function FeaturedBanner({ show, label = "Featured" }: { show: Show & { coverUrl?: string | null }; label?: string }) {
  return (
    <section className="on-hoard fade-up grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" aria-label={label}>
      <div className="relative aspect-square md:aspect-auto md:min-h-[34rem]">
        <Poster show={show} ratio="fill" caption={false} className="!rounded-none" focus={{ x: 50, y: 25 }} />
      </div>
      <div className="flex max-w-[44rem] flex-col justify-center px-4 py-8 sm:px-6 md:p-12 lg:p-16">
        <h2 className="text-[clamp(2.5rem,5vw,4.75rem)] leading-none">{show.title}</h2>
        <p className="mt-5 max-w-[48ch] leading-relaxed">{show.description}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href={`/show/${show.slug}?autoplay=1`} className="btn btn-primary !min-h-13 !px-6">
            <Play size={18} fill="currentColor" strokeWidth={0} aria-hidden /> Watch now
          </Link>
          <Link href={`/show/${show.slug}`} className="btn btn-ghost !min-h-13 !px-6">
            Details
          </Link>
        </div>
        <p className="mt-6 text-[15px] tabular-nums text-muted">
          {show.genres.join(", ")}, rated {show.rating.toFixed(1)}
          {show.plays > 0 && `, ${formatCount(show.plays)} plays`}
        </p>
      </div>
    </section>
  );
}
