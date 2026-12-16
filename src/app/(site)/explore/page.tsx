import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import SearchBox from "@/components/SearchBox";
import Shelf from "@/components/Shelf";
import Top10Row from "@/components/Top10Row";
import { PosterArt } from "@/components/Poster";
import BrowseStyles from "@/components/SeeAll/BrowseStyles";
import { ShelfSkeleton } from "@/components/SeeAll/Skeletons";
import { MOST_SEARCHED } from "@/lib/data";
import { listGenreCovers, listGenres, listShows } from "@/lib/catalog";
import { genreTileDefault } from "@/lib/imageDefaults";

export const metadata: Metadata = { title: "Explore | TaleStream" };

async function ExploreContent({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const [all, genres, covers] = await Promise.all([listShows({ sort: "popular", limit: 300 }), listGenres(), listGenreCovers()]);
  const recommended = [...all].sort((a, b) => b.rating - a.rating || b.plays - a.plays).slice(0, 12);
  const top = all.slice(0, 15);

  const tiles = genres.map((g, i) => {
    const inGenre = all.filter((s) => s.genres.some((x) => x.toLowerCase() === g.toLowerCase()));
    const lead = inGenre[0];
    return { name: g, count: inGenre.length, cover: covers[g.toLowerCase()] ?? genreTileDefault(g), hue: lead?.hue ?? (i * 23 + 8) % 360, kind: lead?.kind ?? ("original" as const) };
  });

  return (
    // key remounts the box when a Most searched chip changes ?q=
    <SearchBox key={q} initialQuery={q} trending={top} suggestions={MOST_SEARCHED}>
      <BrowseStyles />
      <h1 className="sr-only">Explore</h1>
      <section className="fade-up mx-auto w-full max-w-[1600px] px-4 pt-2 sm:px-6 lg:px-10" aria-label="Most searched">
        <h2 className="font-display mb-3 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em]">Most searched</h2>
        <div className="flex flex-wrap gap-2">
          {MOST_SEARCHED.map((m) => (
            <Link key={m} href={`/explore?q=${encodeURIComponent(m)}`} className="ts-chip">
              {m}
            </Link>
          ))}
        </div>
      </section>

      <Shelf title="Recommended for you" shows={recommended} seeAllHref="/see-all/recommended" />
      <Top10Row title="Top 15" subtitle="Most played right now" shows={top} seeAllHref="/see-all/top" />

      <section className="fade-up mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-10" aria-label="Browse by genre">
        <h2 className="font-display mb-3 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em]">Browse by genre</h2>
        <div className="grid grid-cols-2 gap-3 min-[560px]:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {tiles.map((t) => (
            <Link
              key={t.name}
              href={`/genre/${encodeURIComponent(t.name)}`}
              className="group relative isolate block aspect-[16/11] overflow-hidden rounded-[var(--r-md)] border border-border"
            >
              <div className="absolute inset-0 -z-10 transition-transform duration-[800ms] ease-[var(--ease)] [@media(hover:hover)]:group-hover:scale-[1.06]">
                {t.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.cover} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <PosterArt hue={t.hue} kind={t.kind} seed={t.hue * 11 + t.name.length} variant="wide" />
                )}
              </div>
              <div className="ts-caption absolute inset-x-2 bottom-2 flex items-end justify-between gap-2 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <p className="font-display truncate text-base font-semibold leading-tight">{t.name}</p>
                  <p className="text-xs tabular-nums text-muted">
                    {t.count} {t.count === 1 ? "title" : "titles"}
                  </p>
                </div>
                <ArrowUpRight size={17} aria-hidden className="mb-0.5 shrink-0 text-muted transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-fg" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </SearchBox>
  );
}

export default function ExplorePage(props: Parameters<typeof ExploreContent>[0]) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true">
          <div className="px-4 pb-4 pt-3 sm:px-6 lg:px-10">
            <div className="skeleton mx-auto h-14 max-w-3xl !rounded-full" />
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
