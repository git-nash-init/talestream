import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import HeroCarousel from "@/components/HeroCarousel";
import Shelf from "@/components/Shelf";
import GenreTiles from "@/components/GenreTiles";
import PremiumBand from "@/components/PremiumBand";
import EpisodeGrid from "@/components/EpisodeGrid";
import { toPlayEpisodes } from "@/components/Player/types";
import Stagger from "@/components/SeeAll/Stagger";
import EmptyState from "@/components/SeeAll/EmptyState";
import { HeroSkeleton, ShelfSkeleton } from "@/components/SeeAll/Skeletons";
import { listEpisodes, listShows } from "@/lib/catalog";

export const metadata: Metadata = { title: "Popular – TaleStream" };

const GENRE_SHELVES = ["Drama", "Romance", "Crime", "Thriller", "Horror", "Comedy", "Family Drama", "Fantasy"];

async function PopularContent() {
  const all = await listShows({ sort: "popular", limit: 300 });
  if (all.length === 0) {
    return (
      <div className="mx-auto min-h-[55dvh] max-w-[1600px] px-4 pt-10 sm:px-6 lg:px-10">
        <EmptyState title="The shelves are being stocked" hint="New audiobooks and series are on their way. Check back soon." />
      </div>
    );
  }
  const nonByte = all.filter((s) => s.kind !== "byte");
  const featured = nonByte.slice(0, 5);
  const top10 = nonByte.slice(0, 10);
  const topRated = [...nonByte].sort((a, b) => b.rating - a.rating || b.plays - a.plays);
  const tv = all.filter((s) => s.kind === "tv");

  // a young catalogue would print the same few posters in every row: say it once instead
  if (nonByte.length < 4) {
    const lead = featured[0] ?? all[0];
    const episodes = toPlayEpisodes(await listEpisodes(lead.slug)).slice(0, 6);
    return (
      <>
        <HeroCarousel shows={featured} />
        {all.length > 1 && <Shelf title="Now streaming" shows={all} />}
        {episodes.length > 0 && (
          <section className="mx-auto w-full max-w-[1600px] px-4 pt-10 sm:px-6 md:pt-14 lg:px-10" aria-label={`Episodes of ${lead.title}`}>
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 className="section-title">Start {lead.title}</h2>
              <Link href={`/show/${lead.slug}`} className="text-link inline-flex min-h-11 shrink-0 items-center text-[15px] font-medium">
                All episodes
              </Link>
            </div>
            <EpisodeGrid show={lead} episodes={episodes} wide />
          </section>
        )}
        <GenreTiles shows={all} stockedOnly />
        <PremiumBand />
      </>
    );
  }

  return (
    <>
      <HeroCarousel shows={featured} />
      <div>
        <Stagger index={0}>
          <Shelf ranked title="Top 10" subtitle="Ranked by plays" shows={top10} seeAllHref="/see-all/top" />
        </Stagger>
        <Stagger index={1}>
          <Shelf title="Highest rated" shows={topRated} seeAllHref="/see-all/recommended" />
        </Stagger>
        <Stagger index={2}>
          <Shelf title="Series to watch" subtitle="Short episodes you can finish in a sitting" shows={tv} seeAllHref="/tv" />
        </Stagger>
        {GENRE_SHELVES.map((g, i) => (
          <Stagger key={g} index={i + 3}>
            <Shelf title={`Popular in ${g}`} shows={all.filter((s) => s.genres.includes(g))} seeAllHref={`/genre/${encodeURIComponent(g)}`} />
          </Stagger>
        ))}
      </div>
      <GenreTiles shows={all} stockedOnly />
      <PremiumBand />
    </>
  );
}

export default function PopularPage() {
  return (
    <>
      <h1 className="sr-only">TaleStream: popular now</h1>
      <Suspense
        fallback={
          <>
            <HeroSkeleton />
            <ShelfSkeleton />
            <ShelfSkeleton />
          </>
        }
      >
        <PopularContent />
      </Suspense>
    </>
  );
}
