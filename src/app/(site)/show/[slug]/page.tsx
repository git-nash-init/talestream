import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Headphones, Star } from "lucide-react";
import EpisodeGrid from "@/components/EpisodeGrid";
import Shelf from "@/components/Shelf";
import ActionRow from "@/components/Player/ActionRow";
import Cover, { coverBackground } from "@/components/Player/Cover";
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

const KIND_LABEL = { audiobook: "Audiobook", original: "Original series", tv: "Video series", byte: "Bytes" } as const;

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const show = await getShow(slug);
  return show
    ? { title: `${show.title} – TaleStream`, description: show.description }
    : { title: "Not found – TaleStream" };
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
    !episodes.length ? "Episodes coming soon" : freeCount === episodes.length ? "Every episode is free" : `${freeCount} free ${freeCount === 1 ? "episode" : "episodes"}, the rest on Premium`;

  return (
    <div>
      <PlayerStyles />

      {/* hero: the cover becomes the backdrop, a glass panel carries the information */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden className="absolute inset-0 -z-10">
          {show.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={show.coverUrl} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-3xl" />
          ) : (
            <div className="absolute inset-0 scale-110 opacity-70 blur-2xl" style={{ background: coverBackground(show.hue) }} />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-bg/0 via-bg/45 to-bg" />
        </div>

        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 md:px-8 md:pb-12 md:pt-12">
          <div className="grid items-end gap-5 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-9 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <div className="fade-up mx-auto w-[46%] max-w-[13rem] md:mx-0 md:w-full md:max-w-none">
              <Cover show={show} ratio="2 / 3" rounded="rounded-[var(--r-lg)]" eager className="shadow-[0_28px_60px_-22px_rgb(0_0_0/0.7)]" />
            </div>

            <div className="glass-strong fade-up p-5 sm:p-7" style={{ animationDelay: "80ms" }}>
              <p className="text-sm text-muted">
                {KIND_LABEL[show.kind]} <span aria-hidden>·</span> {show.language}
              </p>
              <h1 className="font-display mt-1.5 text-[clamp(2.25rem,6vw,4.25rem)] font-semibold leading-[1.02] tracking-[-0.025em]">{show.title}</h1>

              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums text-muted">
                <span className="flex items-center gap-1 text-fg">
                  <Star size={14} strokeWidth={1.75} fill="currentColor" />
                  {show.rating}
                </span>
                <span aria-hidden>·</span>
                <span className="flex items-center gap-1">
                  <Headphones size={14} strokeWidth={1.75} />
                  {formatCount(show.plays)} plays
                </span>
                <span aria-hidden>·</span>
                <span>{show.episodes} episodes</span>
                <span aria-hidden>·</span>
                <span>{runtime(totalMin)}</span>
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {show.genres.map((g) => (
                  <Link key={g} href={`/explore?genre=${encodeURIComponent(g)}`} className="chip">
                    {g}
                  </Link>
                ))}
                {show.isNew && <span className="chip !border-accent text-accent">New</span>}
              </div>

              <Synopsis text={show.description} className="mt-4" />

              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
                <PlayButton slug={show.slug} episodes={episodes} />
                <ActionRow show={show} className="flex-wrap" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* episodes */}
      <section className="mx-auto max-w-[1200px] px-4 pb-6 md:px-8">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8">
          <div className="glass p-3 sm:p-5">
            <h2 className="font-display mb-3 px-1.5 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold">
              Episodes <span className="text-base font-normal tabular-nums text-muted">{episodes.length}</span>
            </h2>
            {episodes.length ? (
              <EpisodeGrid show={show} episodes={episodes} />
            ) : (
              <p className="px-1.5 pb-3 text-muted">Episodes for {show.title} are being prepared. Check back soon.</p>
            )}
          </div>

          <aside className="glass p-5 lg:!sticky lg:top-20">
            <h2 className="font-display text-xl font-semibold">About this show</h2>
            <dl className="mt-3 divide-y divide-[var(--border)] text-[15px]">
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
    <div className="px-4 py-6 md:px-8" aria-hidden>
      <div className="skeleton mb-4 h-6 w-40" />
      <div className="no-scrollbar flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton aspect-[2/3] w-36 shrink-0 !rounded-[var(--r-md)] sm:w-40" />
        ))}
      </div>
    </div>
  );
}

function ShowSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading show">
      <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 md:px-8 md:pb-12 md:pt-12">
        <div className="grid items-end gap-5 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-9 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <div className="skeleton mx-auto aspect-[2/3] w-[46%] max-w-[13rem] !rounded-[var(--r-lg)] md:mx-0 md:w-full md:max-w-none" />
          <div className="glass-strong p-5 sm:p-7">
            <div className="skeleton h-4 w-40" />
            <div className="skeleton mt-4 h-12 w-3/4 sm:h-16" />
            <div className="skeleton mt-4 h-4 w-2/3" />
            <div className="mt-4 flex gap-2">
              <div className="skeleton h-9 w-20 !rounded-full" />
              <div className="skeleton h-9 w-24 !rounded-full" />
            </div>
            <div className="skeleton mt-5 h-16 w-full" />
            <div className="skeleton mt-6 h-[52px] w-56 !rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[1200px] px-4 md:px-8">
        <div className="glass p-5">
          <div className="skeleton mb-4 h-7 w-32" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton mb-2 h-16 w-full" />
          ))}
        </div>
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
