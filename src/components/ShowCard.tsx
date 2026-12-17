import Link from "next/link";
import { Play } from "lucide-react";
import Poster from "./Poster";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

type CardShow = Show & { coverUrl?: string | null };

/** A poster with its title printed underneath. Give it a rank and the number leads the title. */
export default function ShowCard({
  show,
  rank,
  className = "w-36 sm:w-44 lg:w-52",
}: {
  show: CardShow;
  rank?: number;
  className?: string;
}) {
  return (
    <Link href={`/show/${show.slug}`} className={`group block shrink-0 snap-start ${className}`}>
      <span className="poster-frame block">
        <Poster show={show} caption={false} />
        {show.isNew && <span className="absolute left-0 top-3 bg-accent px-2.5 py-1 text-[13px] font-semibold leading-none text-accent-ink">New</span>}
        <span aria-hidden className="play-fab absolute bottom-3 right-3 grid size-11 place-items-center rounded-[var(--r-sm)] bg-accent text-accent-ink">
          <Play size={18} fill="currentColor" strokeWidth={0} />
        </span>
      </span>
      <span className="mt-3 flex items-start gap-3">
        {rank !== undefined && (
          <span className="font-display shrink-0 text-[3.25rem] leading-[0.8] text-accent">
            <span className="sr-only">Number </span>
            {rank}
          </span>
        )}
        <span className="min-w-0">
          <span className="card-title line-clamp-2 font-semibold leading-snug">{show.title}</span>
          <span className="mt-0.5 block truncate text-sm tabular-nums text-muted">
            {show.genres[0] ?? show.language}
            {show.plays > 0 && `, ${formatCount(show.plays)} plays`}
          </span>
        </span>
      </span>
    </Link>
  );
}
