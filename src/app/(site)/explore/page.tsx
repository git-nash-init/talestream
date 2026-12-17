import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import Shelf from "@/components/Shelf";
import GenreTiles from "@/components/GenreTiles";
import BrowseStyles from "@/components/SeeAll/BrowseStyles";
import { ShelfSkeleton } from "@/components/SeeAll/Skeletons";
import { MOST_SEARCHED } from "@/lib/data";
import { listShows } from "@/lib/catalog";

export const metadata: Metadata = { title: "Explore | TaleStream" };

async function ExploreContent({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const all = await listShows({ sort: "popular", limit: 300 });
  const recommended = [...all].sort((a, b) => b.rating - a.rating || b.plays - a.plays).slice(0, 12);
  const top = all.slice(0, 15);

  return (
    // key remounts the box when a Most searched chip changes ?q=
    <SearchBox key={q} title="Explore" initialQuery={q} trending={top} suggestions={MOST_SEARCHED}>
      <BrowseStyles />
      <section className="fade-up mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6 lg:px-10" aria-label="Most searched">
        <h2 className="section-title mb-3">Most searched</h2>
        <div className="flex flex-wrap gap-2">
          {MOST_SEARCHED.map((m) => (
            <Link key={m} href={`/explore?q=${encodeURIComponent(m)}`} className="ts-chip">
              {m}
            </Link>
          ))}
        </div>
      </section>

      <Shelf title="Recommended for you" shows={recommended} seeAllHref="/see-all/recommended" />
      <Shelf ranked title="Top 15" subtitle="Most played" shows={top} seeAllHref="/see-all/top" />

      <GenreTiles shows={all} />
    </SearchBox>
  );
}

export default function ExplorePage(props: Parameters<typeof ExploreContent>[0]) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true">
          <div className="px-4 pb-4 pt-3 sm:px-6 lg:px-10">
            <div className="skeleton h-14 max-w-3xl" />
          </div>
          <ShelfSkeleton />
          <ShelfSkeleton />
        </div>
      }
    >
      <ExploreContent {...props} />
    </Suspense>
  );
}
