import type { NextRequest } from "next/server";
import { getProcessingStatuses } from "@/lib/db/media";
import { revalidateCatalog } from "@/lib/db/cache";
import { takePendingRevalidations } from "@/lib/video/queue";
import { StorageError } from "@/lib/storage";
import { adminRoute, json } from "../../upload/_lib/http";

/**
 * GET /api/admin/media/status?ids=1,2,3
 *   -> {items: [{id, processingStatus, processingError, audioMediaId, durationSec}]}
 * Polled by the admin UI (every 5 s while something is queued/processing). Up to 200 ids;
 * deleted/unknown ids are omitted. Also flushes catalog revalidations left by finished jobs.
 */
export async function GET(req: NextRequest) {
  return adminRoute(req, { mutate: false }, async () => {
    const raw = req.nextUrl.searchParams.get("ids") ?? "";
    if (raw.length > 4000) throw new StorageError("Too many ids", 400, "bad_id");
    const ids = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{1,15}$/.test(s))
      .map(Number);
    const slugs = takePendingRevalidations();
    for (const s of slugs) revalidateCatalog(s);
    const items = await getProcessingStatuses(ids);
    return json({ items });
  });
}
