import { Suspense } from "react";
import type { Metadata } from "next";
import VerticalFeed from "@/components/VerticalFeed";
import { FeedSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows } from "@/lib/catalog";

export const metadata: Metadata = { title: "TaleStream TV" };

async function TvFeed() {
  const [tv, bytes] = await Promise.all([
    listShows({ kind: "tv", sort: "popular", limit: 100 }),
    listShows({ kind: "byte", sort: "popular", limit: 100 }),
  ]);
  return <VerticalFeed shows={[...tv, ...bytes]} title="TaleStream TV" />;
}

export default function TvPage() {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <TvFeed />
    </Suspense>
  );
}
