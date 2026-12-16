import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { getMedia, listMedia } from "@/lib/db/media";
import { PageHeader, Pager } from "@/components/admin/ui";
import MediaLibrary from "@/components/admin/MediaLibrary";
import { firstParam, pageParam } from "@/components/admin/format";

export const metadata: Metadata = { title: "Media library" };

const PAGE_SIZE = 24;

export default async function MediaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = firstParam(sp.q).slice(0, 100);
  const kindRaw = firstParam(sp.kind);
  const kind = kindRaw === "audio" || kindRaw === "video" || kindRaw === "image" ? kindRaw : "";
  const page = pageParam(sp.page);
  const { items, total } = await listMedia({ q: q || undefined, kind: kind || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });

  // Audio-only copies are grouped under their video. If the video is not on this page, look its name up
  // so the row can still say "Audio of <file>".
  const onPage = new Set(items.map((m) => m.id));
  const missing = [
    ...new Set(
      items
        .map((m) => (m as { derivedFromId?: number | null }).derivedFromId)
        .filter((id): id is number => typeof id === "number" && !onPage.has(id)),
    ),
  ].slice(0, 24);
  const parentNames: Record<number, string> = {};
  await Promise.all(
    missing.map(async (id) => {
      try {
        const p = await getMedia(id);
        if (p) parentNames[id] = p.storedName;
      } catch {
        /* the row falls back to "Audio of a video" */
      }
    }),
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Media" }]}
        title="Media library"
        subtitle="Every audio, video and image file you have uploaded, with its size and length. Rename a file here, or delete one you no longer need."
      />
      <MediaLibrary items={items} total={total} filtered={!!(q || kind)} openUpload={firstParam(sp.upload) === "1"} parentNames={parentNames} />
      <Pager basePath="/admin/media" params={{ q: q || undefined, kind: kind || undefined }} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
