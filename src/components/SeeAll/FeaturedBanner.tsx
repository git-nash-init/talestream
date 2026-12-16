import Link from "next/link";
import { Play, Star } from "lucide-react";
import Poster from "../Poster";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

/** One big featured title on generated art with a glass info plate (Originals). */
export default function FeaturedBanner({ show, eyebrow = "Featured" }: { show: Show & { coverUrl?: string | null }; eyebrow?: string }) {
  return (
    <section className="fade-up mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 sm:pt-5 lg:px-10" aria-label={eyebrow}>
      <div className="group relative isolate overflow-hidden rounded-[var(--r-lg)] border border-border">
        <div className="absolute inset-0 -z-10 transition-transform duration-[900ms] ease-[var(--ease)] [@media(hover:hover)]:group-hover:scale-[1.035]">
          <Poster show={show} ratio="fill" caption={false} className="!rounded-none" />
        </div>
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-black/45 to-transparent" />
        <div className="flex min-h-[26rem] items-end p-3 sm:min-h-[30rem] sm:p-6 lg:min-h-[34rem] lg:p-8">
          <div className="glass-strong w-full max-w-[36rem] p-5 sm:p-7">
            <p className="text-[13px] font-medium text-accent">{eyebrow}</p>
            <h2 className="font-display mt-1.5 text-[clamp(2rem,4.6vw,3.5rem)] font-medium leading-[1] tracking-[-0.03em]">{show.title}</h2>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums text-muted">
              <span className="inline-flex items-center gap-1.5 text-fg">
                <Star size={13} aria-hidden /> {show.rating.toFixed(1)}
              </span>
              <span>{show.genres.join(", ")}</span>
              <span>{formatCount(show.plays)} plays</span>
            </p>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-fg/80 sm:text-base">{show.description}</p>
            <div className="mt-5 flex gap-3">
              <Link href={`/show/${show.slug}?autoplay=1`} className="btn btn-primary">
                <Play size={17} fill="currentColor" strokeWidth={0} aria-hidden /> Start listening
              </Link>
              <Link href={`/show/${show.slug}`} className="btn btn-ghost">
                Details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
