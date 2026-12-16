import { assembleUpload, readUploadMeta } from "@/lib/storage";
import { createMediaFromUpload } from "@/lib/db/media";
import { adminRoute, json, readJson } from "../_lib/http";

/**
 * POST {uploadId, durationSec?, showId?, episodeNumber?, as?: "episode"|"cover"} -> MediaDTO
 * Verifies every chunk, exact size, magic bytes and sha256, moves the file into its managed
 * place and inserts the media_files row (status 'ready').
 */
export async function POST(req: Request) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const body = await readJson<{
      uploadId?: unknown;
      durationSec?: unknown;
      showId?: unknown;
      episodeNumber?: unknown;
      as?: unknown;
    }>(req);
    const meta = await readUploadMeta(typeof body.uploadId === "string" ? body.uploadId : "", admin.id);
    const assembled = await assembleUpload(meta);
    try {
      const media = await createMediaFromUpload(assembled, {
        adminId: admin.id,
        durationSec: body.durationSec,
        showId: body.showId,
        episodeNumber: body.episodeNumber,
        as: body.as,
      });
      return json(media, 201);
    } finally {
      assembled.release();
    }
  });
}
