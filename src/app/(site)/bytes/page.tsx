import { Suspense } from "react";
import type { Metadata } from "next";
import VerticalFeed from "@/components/VerticalFeed";
import { FeedSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows } from "@/lib/catalog";

export const metadata: Metadata = { title: "Bytes | TaleStream" };

async function BytesFeed() {
  const bytes = await listShows({ kind: "byte", sort: "popular", limit: 100 });
  return <VerticalFeed shows={bytes} title="Bytes" clipsPerShow={4} />;
}

export default function BytesPage() {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <BytesFeed />
    </Suspense>
  );
}
