import { Suspense } from "react";
import type { Metadata } from "next";
import Shelf from "@/components/Shelf";
import Top10Row from "@/components/Top10Row";
import ComingSoon from "@/components/SeeAll/ComingSoon";
import BrowseHeader from "@/components/SeeAll/PageHeader";
import Stagger from "@/components/SeeAll/Stagger";
import EmptyState from "@/components/SeeAll/EmptyState";
import { PageSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows, listSiteImages, newShows, topShows } from "@/lib/catalog";
import { bundledImage } from "@/lib/imageDefaults";

export const metadata: Metadata = { title: "New & Hot – TaleStream" };

async function NewHotContent() {
  const [hottest, fresh, all, images] = await Promise.all([topShows(15), newShows(20), listShows({ sort: "popular", limit: 300 }), listSiteImages()]);
  if (all.length === 0) {
    return (
      <div className="mx-auto min-h-[55dvh] max-w-[1600px] px-4 pt-10 sm:px-6 lg:px-10">
        <EmptyState title="Nothing new yet" hint="Fresh releases will show up here as soon as they are published." />
      </div>
    );
  }

  const freshSlugs = new Set(fresh.map((s) => s.slug));
  // Deterministic "upcoming" slate: shows not already marked new, lowest plays first.
  const upcoming = all
    .filter((s) => !freshSlugs.has(s.slug) && s.kind !== "byte")
    .sort((a, b) => a.plays - b.plays)
    .slice(0, 8);

  return (
    <>
      <BrowseHeader title="New & Hot" hue={8} kind="tv" backHref={null} description="What everyone is playing, and what lands next" imageUrl={images["banner:new-hot"] ?? bundledImage("banner:new-hot")} />
      <div className="mt-2">
        <Stagger index={0}>
          <Top10Row title="Hottest this week" subtitle="Top 15 by plays" shows={hottest} />
        </Stagger>
        <Stagger index={1}>
          <Shelf title="Just added" shows={fresh} seeAllHref="/see-all/new" />
        </Stagger>
        <Stagger index={2}>
          <ComingSoon title="Coming soon" shows={upcoming} />
        </Stagger>
      </div>
    </>
  );
}

export default function NewHotPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewHotContent />
    </Suspense>
  );
}
