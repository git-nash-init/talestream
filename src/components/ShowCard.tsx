import Link from "next/link";
import { Headphones, Play } from "lucide-react";
import Poster from "./Poster";
import BrowseStyles from "./SeeAll/BrowseStyles";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

type CardShow = Show & { coverUrl?: string | null };

/** Poster with a glass caption (title, genre, plays). Not a link: use inside your own <Link>. */
export function ShowCardBody({ show, rank, blur = false }: { show: CardShow; rank?: number; blur?: boolean }) {
  const Icon = show.kind === "tv" || show.kind === "byte" ? Play : Headphones;
  return (
    <div className="hover-card relative overflow-hidden rounded-[var(--r-md)] border border-border bg-surface">
      <BrowseStyles />
      <Poster show={show} caption={false} className="!rounded-none" />

      {rank !== undefined ? (
        <span className="glass-pill !absolute left-2 top-2 grid h-7 min-w-7 place-items-center px-2 text-xs font-semibold tabular-nums">{rank}</span>
      ) : (
        show.isNew && (
          <span className="absolute left-2 top-2 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-ink">New</span>
        )
      )}

      <span aria-hidden className="play-fab glass-pill !absolute right-2 top-2 grid size-9 place-items-center">
        <Play size={15} fill="currentColor" strokeWidth={0} />
      </span>

      <div className={`ts-caption ${blur ? "ts-caption-blur" : ""} absolute inset-x-2 bottom-2 rounded-lg px-2.5 py-2`}>
        <p className="font-display line-clamp-2 text-[0.9rem] font-semibold leading-[1.15] text-fg">{show.title}</p>
        <p className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums text-muted">
          <span className="min-w-0 truncate">{show.genres[0] ?? show.language}</span>
          {show.plays > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1">
              <Icon size={11} aria-hidden />
              {formatCount(show.plays)}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

export default function ShowCard({
  show,
  rank,
  blur = false,
  className = "w-36 sm:w-40 lg:w-44",
}: {
  show: CardShow;
  rank?: number;
  /** real backdrop blur on the caption (desktop only); use in grids, not in long horizontal rails */
  blur?: boolean;
  className?: string;
}) {
  return (
    <Link href={`/show/${show.slug}`} className={`group block shrink-0 snap-start rounded-[var(--r-md)] ${className}`}>
      <ShowCardBody show={show} rank={rank} blur={blur} />
    </Link>
  );
}
