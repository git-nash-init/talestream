import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import EpisodeGrid from "@/components/EpisodeGrid";
import Shelf from "@/components/Shelf";
import ActionRow from "@/components/Player/ActionRow";
import Cover from "@/components/Player/Cover";
import PlayButton from "@/components/Player/PlayButton";
import PlayerStyles from "@/components/Player/PlayerStyles";
import Synopsis from "@/components/Player/Synopsis";
import { toPlayEpisodes } from "@/components/Player/types";
import { getShow, listEpisodes, similarShows } from "@/lib/catalog";
import { formatCount } from "@/lib/data";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ autoplay?: string | string[] }>;
};

const KIND_LABEL = { original: "Original series", tv: "Video series", byte: "Bytes" } as const;

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const show = await getShow(slug);
  return show
    ? { title: `${show.title} | TaleStream`, description: show.description }
    : { title: "Not found | TaleStream" };
}

const runtime = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min}m`);

async function ShowPageInner({ params, searchParams }: Props) {
  const { slug } = await params;
  const show = await getShow(slug);
  if (!show) notFound();

  // "Play now" links use ?autoplay=1. Saved progress lives on the device, so the watch page
  // (client) resolves "resume episode or the first one" when no ?episode is given.
  const { autoplay } = await searchParams;
  if ((Array.isArray(autoplay) ? autoplay[0] : autoplay) === "1") redirect(`/watch/${show.slug}`);

  const episodes = toPlayEpisodes(await listEpisodes(show.slug));
  const totalSec = episodes.reduce((n, e) => n + e.durationSec, 0);
  const totalMin = totalSec ? Math.round(totalSec / 60) : show.episodes * show.episodeMinutes;
  const freeCount = episodes.filter((e) => e.isFree).length;
  const access =
    !episodes.length ? "Episodes coming soon" : freeCount === episodes.length ? "Every episode is free" : freeCount === 0 ? "Every episode is on Premium" : `${freeCount} free ${freeCount === 1 ? "episode" : "episodes"}, the rest on Premium`;

  return (
    <div>
      <PlayerStyles />

      {/* the show's own hoarding: poster to the bottom edge, the words on flat red */}
      <section className="on-hoard -mt-[var(--topnav-h)] pt-[var(--topnav-h)]">
        <div className="mx-auto grid max-w-[1600px] gap-6 px-4 pt-6 sm:px-6 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-10 md:pt-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16 lg:px-10">
          <div className="fade-up w-[55%] self-end md:w-full">
            <Cover show={show} ratio="2 / 3" rounded="rounded-none" eager />
          </div>

          <div className="fade-up min-w-0 pb-8 md:self-center md:pb-12" style={{ animationDelay: "60ms" }}>
            <h1 className="text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.96]">{show.title}</h1>
            <p className="mt-4 text-[15px] tabular-nums text-muted md:mt-6">
              {show.language} {KIND_LABEL[show.kind].toLowerCase()}, {show.episodes} {show.episodes === 1 ? "episode" : "episodes"}{totalMin > 0 && `, ${runtime(totalMin)} in all`}, rated {show.rating.toFixed(1)}
              {show.plays > 0 && `, ${formatCount(show.plays)} plays`}
            </p>
            <Synopsis text={show.description} className="mt-4" />
            <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
              <PlayButton slug={show.slug} episodes={episodes} />
              <ActionRow show={show} className="flex-wrap" />
            </div>
          </div>
        </div>
      </section>

      {/* episodes */}
      <section className="mx-auto max-w-[1600px] px-4 pt-10 sm:px-6 md:pt-16 lg:px-10">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div>
            <h2 className="section-title mb-4">
              Episodes <span className="font-sans text-base tabular-nums text-muted">{episodes.length}</span>
            </h2>
            {episodes.length ? (
              <EpisodeGrid show={show} episodes={episodes} />
            ) : (
              <p className="pb-3 text-muted">Episodes for {show.title} are being prepared. Check back soon.</p>
            )}
          </div>

          <aside className="lg:sticky lg:top-24">
            <h2 className="section-title">About this show</h2>
            <dl className="mt-4 divide-y divide-border border-y border-border">
              {[
                ["Format", KIND_LABEL[show.kind]],
                ["Language", show.language],
                ["Episodes", String(show.episodes)],
                ["Typical length", `${show.episodeMinutes} min`],
                ["Access", access],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-muted">Genres</dt>
                <dd className="flex flex-wrap justify-end gap-x-3">
                  {show.genres.map((g) => (
                    <Link key={g} href={`/explore?genre=${encodeURIComponent(g)}`} className="text-link">
                      {g}
                    </Link>
                  ))}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </section>

      <Suspense fallback={<ShelfSkeleton />}>
        <Similar slug={show.slug} />
      </Suspense>
    </div>
  );
}

async function Similar({ slug }: { slug: string }) {
  const shows = await similarShows(slug, 10);
  return <Shelf title="More like this" shows={shows} />;
}

function ShelfSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-14 sm:px-6 lg:px-10" aria-hidden>
      <div className="skeleton mb-4 h-6 w-40" />
      <div className="no-scrollbar flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton aspect-[2/3] w-36 shrink-0  sm:w-40" />
        ))}
      </div>
    </div>
  );
}

function ShowSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading show">
      <div className="on-hoard">
        <div className="mx-auto grid max-w-[1600px] gap-6 px-4 pt-6 sm:px-6 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-10 md:pt-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16 lg:px-10">
          <div className="skeleton aspect-[2/3] w-[55%] !rounded-none md:w-full" />
          <div className="pb-8 md:self-center">
            <div className="skeleton h-16 w-3/4 md:h-24" />
            <div className="skeleton mt-5 h-4 w-2/3" />
            <div className="skeleton mt-5 h-16 w-full max-w-xl" />
            <div className="skeleton mt-7 h-13 w-56" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[1600px] px-4 pt-10 sm:px-6 md:pt-16 lg:px-10">
        <div className="skeleton mb-4 h-8 w-40" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="skeleton mb-2 h-16 w-full" />
        ))}
      </div>
    </div>
  );
}

export default function ShowPage(props: Props) {
  return (
    <Suspense fallback={<ShowSkeleton />}>
      <ShowPageInner {...props} />
    </Suspense>
  );
}
