import { Suspense } from "react";
import type { Metadata } from "next";
import AudiobookBrowser from "@/components/SeeAll/AudiobookBrowser";
import BrowseHeader from "@/components/SeeAll/PageHeader";
import { HeaderSkeleton, ShelfSkeleton } from "@/components/SeeAll/Skeletons";
import { listShows, listSiteImages } from "@/lib/catalog";
import { bundledImage } from "@/lib/imageDefaults";

export const metadata: Metadata = { title: "Audiobooks – TaleStream" };

async function AudiobooksContent() {
  const [books, images] = await Promise.all([listShows({ kind: "audiobook", sort: "popular", limit: 300 }), listSiteImages()]);
  return (
    <>
      <BrowseHeader title="Audiobooks" count={books.length} hue={34} kind="audiobook" backHref={null} description="Learn something, then keep listening" imageUrl={images["banner:audiobooks"] ?? bundledImage("banner:audiobooks")} />
      <AudiobookBrowser shows={books} />
    </>
  );
}

export default function AudioBooksPage() {
  return (
    <Suspense
      fallback={
        <>
          <HeaderSkeleton />
          <ShelfSkeleton />
          <ShelfSkeleton />
        </>
      }
    >
      <AudiobooksContent />
    </Suspense>
  );
}
