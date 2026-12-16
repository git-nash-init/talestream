"use client";
import { useMemo, useState } from "react";
import Shelf from "../Shelf";
import ShowCard from "../ShowCard";
import EmptyState from "./EmptyState";
import BrowseStyles from "./BrowseStyles";
import type { Show } from "@/lib/types";

const ALL = "All";

/** Category chips (one glass bar, plain chips inside) over per-genre shelves or a filtered grid. */
export default function AudiobookBrowser({ shows }: { shows: Show[] }) {
  const [active, setActive] = useState(ALL);
  const genres = useMemo(() => Array.from(new Set(shows.flatMap((s) => s.genres))).sort(), [shows]);
  const filtered = useMemo(() => (active === ALL ? shows : shows.filter((s) => s.genres.includes(active))), [shows, active]);
  const trending = useMemo(() => [...shows].sort((a, b) => b.plays - a.plays), [shows]);

  return (
    <div>
      <BrowseStyles />
      <div className="glass-strong !sticky top-[var(--topnav-h,4rem)] z-30 mt-5 !rounded-none !border-x-0">
        <div
          className="no-scrollbar ts-fade-r mx-auto flex max-w-[1600px] gap-2 overflow-x-auto px-4 py-2 !pr-12 sm:px-6 lg:px-10"
          role="tablist"
          aria-label="Audiobook categories"
        >
          {[ALL, ...genres].map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={active === g}
              data-active={active === g}
              onClick={() => setActive(g)}
              className="ts-chip shrink-0"
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {active === ALL ? (
        <div className="pt-2">
          <Shelf title="Trending audiobooks" shows={trending} />
          {genres.map((g, i) => (
            <div key={g} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Shelf title={g} shows={shows.filter((s) => s.genres.includes(g))} />
            </div>
          ))}
        </div>
      ) : (
        <section className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6 lg:px-10">
          <h2 className="font-display mb-4 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em]">
            {active} <span className="text-base font-normal tabular-nums text-muted">{filtered.length}</span>
          </h2>
          <div key={active} className="grid grid-cols-2 gap-x-3 gap-y-6 min-[480px]:grid-cols-3 sm:gap-x-4 md:grid-cols-4 xl:grid-cols-6">
            {filtered.map((s, i) => (
              <div key={s.slug} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <ShowCard show={s} className="w-full" blur />
              </div>
            ))}
          </div>
          {!filtered.length && <EmptyState title="Nothing here yet" hint="No audiobooks in this category so far." />}
        </section>
      )}
    </div>
  );
}
