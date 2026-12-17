import { Suspense } from "react";
import type { Metadata } from "next";
import Shelf from "@/components/Shelf";
import FeaturedBanner from "@/components/SeeAll/FeaturedBanner";
import Stagger from "@/components/SeeAll/Stagger";
import EmptyState from "@/components/SeeAll/EmptyState";
import { ShelfSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows } from "@/lib/catalog";

export const metadata: Metadata = { title: "Originals – TaleStream" };

async function OriginalsContent() {
  const originals = await listShows({ kind: "original", sort: "popular", limit: 300 });
  if (originals.length === 0) {
    return (
      <div className="mx-auto min-h-[55dvh] max-w-[1600px] px-4 pt-10 sm:px-6 lg:px-10">
        <EmptyState title="No originals yet" hint="Our own series are being recorded. Check back soon." />
      </div>
    );
  }

  const featured = originals[0];
  const genres = Array.from(new Set(originals.flatMap((s) => s.genres)));

  return (
    <>
      {featured && <FeaturedBanner show={featured} label="TaleStream Original" />}
      <div>
        <Stagger index={0}>
          <Shelf ranked title="Trending originals" subtitle="Made for TaleStream" shows={originals.slice(0, 10)} />
        </Stagger>
        {genres.map((g, i) => (
          <Stagger key={g} index={i + 1}>
            <Shelf title={g} shows={originals.filter((s) => s.genres.includes(g))} seeAllHref={`/genre/${encodeURIComponent(g)}`} />
          </Stagger>
        ))}
      </div>
    </>
  );
}

export default function OriginalsPage() {
  return (
    <>
      <h1 className="sr-only">TaleStream Originals</h1>
      <Suspense
        fallback={
          <>
            <div aria-busy="true" className="skeleton min-h-[34rem] !rounded-none" />
            <ShelfSkeleton />
          </>
        }
      >
        <OriginalsContent />
      </Suspense>
    </>
  );
}
