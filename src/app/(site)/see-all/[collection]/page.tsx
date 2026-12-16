import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SortableGrid, { type SortKey } from "@/components/SortableGrid";
import BrowseHeader from "@/components/SeeAll/PageHeader";
import { GridPageSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows, listSiteImages, newShows, topShows } from "@/lib/catalog";
import { bundledImage } from "@/lib/imageDefaults";
import type { ShowDTO } from "@/lib/db/types";

const COLLECTIONS: Record<string, { title: string; hue: number; shows: () => Promise<ShowDTO[]>; sort: SortKey }> = {
  top: { title: "Top charts", hue: 352, shows: () => topShows(300), sort: "popular" },
  new: { title: "New releases", hue: 42, shows: () => newShows(300), sort: "new" },
  free: { title: "Free to listen", hue: 150, shows: () => listShows({ sort: "popular", limit: 300 }).then((r) => r.filter((s) => s.isFree)), sort: "popular" },
  recommended: { title: "Recommended for you", hue: 268, shows: () => listShows({ sort: "rating", limit: 300 }), sort: "rating" },
};

export async function generateMetadata({ params }: { params: Promise<{ collection: string }> }): Promise<Metadata> {
  const { collection } = await params;
  const c = COLLECTIONS[collection.toLowerCase()];
  return { title: `${c?.title ?? "See all"} | TaleStream` };
}

async function SeeAllContent({ params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  const key = decodeURIComponent(collection).toLowerCase();
  const c = COLLECTIONS[key];
  if (!c) notFound();
  const [shows, images] = await Promise.all([c.shows(), listSiteImages()]);

  return (
    <>
      <BrowseHeader title={c.title} count={shows.length} hue={shows[0]?.hue ?? c.hue} kind={shows[0]?.kind} imageUrl={images[`banner:collection:${key}`] ?? bundledImage(`banner:collection:${key}`)} />
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-6 pt-6 sm:px-6 lg:px-10">
        <SortableGrid shows={shows} defaultSort={c.sort} emptyTitle="Nothing in this collection yet" />
      </div>
    </>
  );
}

export default function SeeAllPage(props: Parameters<typeof SeeAllContent>[0]) {
  return (
    <Suspense fallback={<GridPageSkeleton />}>
      <SeeAllContent {...props} />
    </Suspense>
  );
}
