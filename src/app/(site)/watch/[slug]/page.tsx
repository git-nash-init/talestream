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
  if (!show) return { title: "Not found | TaleStream" };
  const n = Number(Array.isArray(episode) ? episode[0] : episode);
  return {
    title: `${show.title}${n ? `, episode ${n}` : ""} | TaleStream`,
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
    <div className="mx-auto max-w-[1600px] px-4 pb-10 pt-4 sm:px-6 lg:px-10" aria-busy="true" aria-label="Loading player">
      <div className="mb-4 flex items-center justify-between">
        <div className="skeleton h-11 w-40" />
        <div className="skeleton h-12 w-48" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_460px]">
        <div>
          <div className="skeleton mx-auto aspect-[9/16] w-[min(100%,calc(min(78dvh,50rem)*9/16))] " />
          <div className="mt-5">
            <div className="skeleton h-8 w-2/3" />
            <div className="skeleton mt-3 h-4 w-1/2" />
            <div className="skeleton mt-6 h-3 w-full" />
            <div className="mt-6 flex items-center justify-center gap-4">
              <div className="skeleton h-12 w-12" />
              <div className="skeleton h-14 w-14" />
              <div className="skeleton h-[72px] w-[72px]" />
              <div className="skeleton h-14 w-14" />
              <div className="skeleton h-12 w-12" />
            </div>
          </div>
        </div>
        <div className="hidden border-l border-border pl-8 lg:block">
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
