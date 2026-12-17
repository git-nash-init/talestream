"use client";
import { useMemo, useState } from "react";
import Shelf from "../Shelf";
import ShowCard from "../ShowCard";
import EmptyState from "./EmptyState";
import BrowseStyles from "./BrowseStyles";
import type { Show } from "@/lib/types";

const ALL = "All";

/** Category tabs over per-genre shelves or a filtered grid. */
export default function AudiobookBrowser({ shows }: { shows: Show[] }) {
  const [active, setActive] = useState(ALL);
  const genres = useMemo(() => Array.from(new Set(shows.flatMap((s) => s.genres))).sort(), [shows]);
  const filtered = useMemo(() => (active === ALL ? shows : shows.filter((s) => s.genres.includes(active))), [shows, active]);
  const trending = useMemo(() => [...shows].sort((a, b) => b.plays - a.plays), [shows]);

  return (
    <div>
      <BrowseStyles />
      {shows.length > 0 && (
        <div className="sticky top-[var(--topnav-h,4rem)] z-30 bg-bg">
          <div className="no-scrollbar tabs mx-auto max-w-[1600px] overflow-x-auto px-4 sm:px-6 lg:px-10" role="tablist" aria-label="Audiobook categories">
            {[ALL, ...genres].map((g) => (
              <button key={g} type="button" role="tab" aria-selected={active === g} onClick={() => setActive(g)} className="tab shrink-0">
                {g}
              </button>
            ))}
          </div>
        </div>
      )}

      {!shows.length ? (
        <EmptyState title="No audiobooks yet" hint="New ones are on their way. There are other stories to start with." action={{ href: "/popular", label: "See what's popular" }} />
      ) : active === ALL ? (
        <div>
          <Shelf title="Trending audiobooks" shows={trending} />
          {genres.map((g, i) => (
            <div key={g} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Shelf title={g} shows={shows.filter((s) => s.genres.includes(g))} />
            </div>
          ))}
        </div>
      ) : (
        <section className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6 lg:px-10">
          <h2 className="section-title mb-4">
            {active} <span className="text-base font-normal tabular-nums text-muted">{filtered.length}</span>
          </h2>
          <div key={active} className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-8 min-[480px]:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-x-5 md:grid-cols-[repeat(4,minmax(0,1fr))] xl:grid-cols-[repeat(6,minmax(0,1fr))]">
            {filtered.map((s, i) => (
              <div key={s.slug} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <ShowCard show={s} className="w-full" />
              </div>
            ))}
          </div>
          {!filtered.length && <EmptyState title="Nothing here yet" hint="No audiobooks in this category so far." />}
        </section>
      )}
    </div>
  );
}
