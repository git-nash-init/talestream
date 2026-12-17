"use client";
import { useMemo, useState } from "react";
import ShowCard from "./ShowCard";
import EmptyState from "./SeeAll/EmptyState";
import type { Show } from "@/lib/types";

export type SortKey = "popular" | "new" | "rating";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "popular", label: "Popular" },
  { key: "new", label: "New" },
  { key: "rating", label: "Top rated" },
];

type GridShow = Show & { coverUrl?: string | null; createdAt?: string };

function sortShows(shows: GridShow[], key: SortKey): GridShow[] {
  const copy = [...shows];
  if (key === "popular") return copy.sort((a, b) => b.plays - a.plays);
  if (key === "rating") return copy.sort((a, b) => b.rating - a.rating || b.plays - a.plays);
  return copy.sort((a, b) => Number(b.isNew) - Number(a.isNew) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

/** 2 / 3 / 4 / 6 poster columns by width. */
export const GRID_CLASS = "grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-8 min-[480px]:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-x-5 md:grid-cols-[repeat(4,minmax(0,1fr))] xl:grid-cols-[repeat(6,minmax(0,1fr))]";

/** Poster grid with a Popular / New / Top rated tabs and a designed empty state. */
export default function SortableGrid({
  shows,
  defaultSort = "popular",
  emptyTitle = "Nothing here yet",
  emptyHint = "New stories land every week. Check back soon.",
}: {
  shows: GridShow[];
  defaultSort?: SortKey;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const [sort, setSort] = useState<SortKey>(defaultSort);
  const sorted = useMemo(() => sortShows(shows, sort), [shows, sort]);

  if (!shows.length) {
    return <EmptyState title={emptyTitle} hint={emptyHint} action={{ href: "/explore", label: "Explore stories" }} />;
  }

  return (
    <>
      {shows.length > 1 && (
        <div role="tablist" aria-label="Sort by" className="tabs mb-8">
          {SORTS.map(({ key, label }) => (
            <button key={key} type="button" role="tab" aria-selected={sort === key} onClick={() => setSort(key)} className="tab">
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={GRID_CLASS}>
        {sorted.map((s, i) => (
          <div key={`${sort}-${s.slug}`} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
            <ShowCard show={s} className="w-full" />
          </div>
        ))}
      </div>
    </>
  );
}
