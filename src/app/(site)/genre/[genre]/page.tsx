import { Suspense } from "react";
import type { Metadata } from "next";
import SortableGrid from "@/components/SortableGrid";
import BrowseHeader from "@/components/SeeAll/PageHeader";
import { GridPageSkeleton } from "@/components/SeeAll/Skeletons";
import { listGenreCovers, listGenres, listShows, listSiteImages } from "@/lib/catalog";
import { genreBannerDefault, genreSlug } from "@/lib/imageDefaults";

async function resolve(raw: string) {
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {}
  const genres = await listGenres();
  return genres.find((g) => g.toLowerCase() === name.trim().toLowerCase()) ?? name.trim();
}

export async function generateMetadata({ params }: { params: Promise<{ genre: string }> }): Promise<Metadata> {
  const { genre } = await params;
  return { title: `${await resolve(genre)} | TaleStream` };
}

async function GenreContent({ params }: { params: Promise<{ genre: string }> }) {
  const { genre } = await params;
  const name = await resolve(genre);
  const [shows, covers, images] = await Promise.all([listShows({ genre: name, sort: "popular", limit: 300 }), listGenreCovers(), listSiteImages()]);
  const lead = shows[0];
  // admin banner, else the admin's genre picture, else the bundled banner
  const banner = images[`banner:genre:${genreSlug(name)}`] ?? covers[name.toLowerCase()] ?? genreBannerDefault(name);

  return (
    <>
      <BrowseHeader title={name} count={shows.length} hue={lead?.hue ?? 20} kind={lead?.kind} imageUrl={banner} />
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-6 pt-6 sm:px-6 lg:px-10">
        <SortableGrid shows={shows} emptyTitle={`No ${name} stories yet`} emptyHint="We add more every week. Try another genre in the meantime." />
      </div>
    </>
  );
}

export default function GenrePage(props: Parameters<typeof GenreContent>[0]) {
  return (
    <Suspense fallback={<GridPageSkeleton />}>
      <GenreContent {...props} />
    </Suspense>
  );
}
