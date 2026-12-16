import { reprocessMedia, writeMediaAudit } from "@/lib/db/media";
import { revalidateCatalog } from "@/lib/db/cache";
import { takePendingRevalidations } from "@/lib/video/queue";
import { StorageError } from "@/lib/storage";
import { adminRoute, json } from "../../../upload/_lib/http";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/media/<id>/reprocess -> {id, processingStatus, processingError, audioMediaId, durationSec}
 * Re-queues a video (faststart check + a fresh audio-only track). 409 while it is processing.
 */
export async function POST(req: Request, ctx: Ctx) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const { id } = await ctx.params;
    if (!/^\d{1,15}$/.test(id)) throw new StorageError("Invalid media id", 400, "bad_id");
    const item = await reprocessMedia(Number(id));
    await writeMediaAudit(admin.id, "media.reprocess", `media:${id}`);
    for (const s of takePendingRevalidations()) revalidateCatalog(s);
    return json(item, 202);
  });
}
