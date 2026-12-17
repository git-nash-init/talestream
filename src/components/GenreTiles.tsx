import Link from "next/link";
import { PosterArt } from "./Poster";
import { listGenreCovers, listGenres } from "@/lib/catalog";
import { genreTileDefault } from "@/lib/imageDefaults";
import type { Show } from "@/lib/types";

/** Genres as printed cards: picture on top, name underneath. `stockedOnly` leaves out genres with no shows. */
export default async function GenreTiles({ shows, stockedOnly = false }: { shows: Show[]; stockedOnly?: boolean }) {
  const [genres, covers] = await Promise.all([listGenres(), listGenreCovers()]);
  const tiles = genres
    .map((name, i) => {
      const inGenre = shows.filter((s) => s.genres.some((x) => x.toLowerCase() === name.toLowerCase()));
      const lead = inGenre[0];
      return {
        name,
        count: inGenre.length,
        cover: covers[name.toLowerCase()] ?? genreTileDefault(name),
        hue: lead?.hue ?? (i * 23 + 8) % 360,
        kind: lead?.kind ?? ("original" as const),
      };
    })
    .filter((t) => !stockedOnly || t.count > 0)
    .sort((a, b) => Number(b.count > 0) - Number(a.count > 0)); // genres with something to watch come first
  if (!tiles.length) return null;

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pt-10 sm:px-6 md:pt-14 lg:px-10" aria-label="Browse by genre">
      <h2 className="section-title mb-5">Browse by genre</h2>
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-6 sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-x-5 lg:grid-cols-[repeat(4,minmax(0,1fr))] xl:grid-cols-[repeat(5,minmax(0,1fr))]">
        {tiles.map((t) => (
          <Link key={t.name} href={`/genre/${encodeURIComponent(t.name)}`} className="group block">
            <span className="poster-frame block aspect-[16/11]">
              {t.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.cover} alt="" loading="lazy" className="poster-img h-full w-full object-cover" />
              ) : (
                <PosterArt hue={t.hue} kind={t.kind} seed={t.hue * 11 + t.name.length} variant="wide" />
              )}
            </span>
            <span className="mt-2.5 flex items-baseline justify-between gap-3">
              <span className="card-title min-w-0 font-semibold">{t.name}</span>
              {t.count > 0 && (
                <span className="shrink-0 text-sm tabular-nums text-muted">
                  {t.count} {t.count === 1 ? "title" : "titles"}
                </span>
              )}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
