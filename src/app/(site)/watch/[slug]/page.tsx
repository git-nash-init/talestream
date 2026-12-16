import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WatchView from "@/components/Player/WatchView";
import { toPlayEpisodes } from "@/components/Player/types";
import { getShow, listEpisodes } from "@/lib/catalog";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ episode?: string | string[] }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { episode } = await searchParams;
  const show = await getShow(slug);
  if (!show) return { title: "Not found – TaleStream" };
  const n = Number(Array.isArray(episode) ? episode[0] : episode);
  return {
    title: `${show.title}${n ? ` · Episode ${n}` : ""} – TaleStream`,
    description: show.description,
  };
}

async function WatchPageInner({ params, searchParams }: Props) {
  const { slug } = await params;
  const show = await getShow(slug);
  if (!show) notFound();
  const episodes = toPlayEpisodes(await listEpisodes(show.slug));

  const raw = (await searchParams).episode;
  const n = Number.parseInt(Array.isArray(raw) ? raw[0] : raw ?? "", 10);
  // null -> the client resumes from saved progress (or the first episode) and fixes the URL
  const episodeParam = Number.isFinite(n) ? n : null;

  return <WatchView show={show} episodes={episodes} episodeParam={episodeParam} />;
}

function WatchSkeleton() {
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-10 pt-3 md:px-8" aria-busy="true" aria-label="Loading player">
      <div className="mb-4 flex items-center justify-between">
        <div className="skeleton h-11 w-40 !rounded-full" />
        <div className="skeleton h-12 w-48 !rounded-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div>
          <div className="skeleton mx-auto aspect-[9/16] w-[min(100%,calc(min(78dvh,50rem)*9/16))] !rounded-[var(--r-lg)]" />
          <div className="glass-strong mt-5 p-4 sm:p-6">
            <div className="skeleton h-8 w-2/3" />
            <div className="skeleton mt-3 h-4 w-1/2" />
            <div className="skeleton mt-6 h-3 w-full !rounded-full" />
            <div className="mt-6 flex items-center justify-center gap-4">
              <div className="skeleton h-12 w-12 !rounded-full" />
              <div className="skeleton h-14 w-14 !rounded-full" />
              <div className="skeleton h-[72px] w-[72px] !rounded-full" />
              <div className="skeleton h-14 w-14 !rounded-full" />
              <div className="skeleton h-12 w-12 !rounded-full" />
            </div>
          </div>
        </div>
        <div className="glass hidden p-4 lg:block">
          <div className="skeleton mb-3 h-7 w-28" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton mb-2 h-16 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function WatchPage(props: Props) {
  return (
    <Suspense fallback={<WatchSkeleton />}>
      <WatchPageInner {...props} />
    </Suspense>
  );
}
