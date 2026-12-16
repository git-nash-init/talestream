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
export const GRID_CLASS = "grid grid-cols-2 gap-x-3 gap-y-6 min-[480px]:grid-cols-3 sm:gap-x-4 md:grid-cols-4 xl:grid-cols-6";

/** Poster grid with a Popular / New / Top rated segmented control and a designed empty state. */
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

  const idx = SORTS.findIndex((s) => s.key === sort);
  return (
    <>
      <div role="tablist" aria-label="Sort by" className="glass-pill relative mb-6 inline-grid grid-cols-3 p-1">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full border border-border transition-transform duration-[350ms] ease-[var(--ease)]"
          style={{ transform: `translateX(${idx * 100}%)`, background: "color-mix(in srgb, var(--fg) 9%, transparent)", boxShadow: "inset 0 1px 0 var(--glass-highlight)" }}
        />
        {SORTS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={sort === key}
            onClick={() => setSort(key)}
            className={`relative z-10 inline-flex h-10 min-w-[5.5rem] items-center justify-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors duration-200 ${
              sort === key ? "text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={GRID_CLASS}>
        {sorted.map((s, i) => (
          <div key={`${sort}-${s.slug}`} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
            <ShowCard show={s} className="w-full" blur />
          </div>
        ))}
      </div>
    </>
  );
}
