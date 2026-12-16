import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import SortableGrid from "@/components/SortableGrid";
import BrowseHeader from "@/components/SeeAll/PageHeader";
import BrowseStyles from "@/components/SeeAll/BrowseStyles";
import { GridPageSkeleton } from "@/components/SeeAll/Skeletons";
import { LANGUAGES } from "@/lib/data";
import { listShows, listSiteImages } from "@/lib/catalog";
import { bundledImage } from "@/lib/imageDefaults";

function resolve(raw: string) {
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {}
  return LANGUAGES.find((l) => l.toLowerCase() === name.trim().toLowerCase()) ?? name.trim();
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${resolve(lang)} stories | TaleStream` };
}

async function LanguageContent({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const name = resolve(lang);
  const [shows, images] = await Promise.all([listShows({ language: name, sort: "popular", limit: 300 }), listSiteImages()]);
  const lead = shows[0];

  return (
    <>
      <BrowseHeader title={name} count={shows.length} hue={lead?.hue ?? 200} kind={lead?.kind} imageUrl={images[`banner:language:${name}`] ?? bundledImage(`banner:language:${name}`)}>
        <BrowseStyles />
        <nav className="no-scrollbar ts-fade-r -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pr-12 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" aria-label="Languages">
          {LANGUAGES.map((l) => (
            <Link
              key={l}
              href={`/language/${encodeURIComponent(l)}`}
              data-active={l.toLowerCase() === name.toLowerCase()}
              aria-current={l.toLowerCase() === name.toLowerCase() ? "page" : undefined}
              className="ts-chip shrink-0"
            >
              {l}
            </Link>
          ))}
        </nav>
      </BrowseHeader>
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-6 pt-6 sm:px-6 lg:px-10">
        <SortableGrid shows={shows} emptyTitle={`No ${name} stories yet`} emptyHint="More languages and titles are on the way." />
      </div>
    </>
  );
}

export default function LanguagePage(props: Parameters<typeof LanguageContent>[0]) {
  return (
    <Suspense fallback={<GridPageSkeleton />}>
      <LanguageContent {...props} />
    </Suspense>
  );
}
