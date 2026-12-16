import type { NextRequest } from "next/server";
import { readUploadMeta, receivedChunks } from "@/lib/storage";
import { adminRoute, json } from "../_lib/http";

/** GET /api/admin/upload/status?uploadId= -> which chunks the server already has (for resuming). */
export async function GET(req: NextRequest) {
  return adminRoute(req, { mutate: false }, async (admin) => {
    const meta = await readUploadMeta(req.nextUrl.searchParams.get("uploadId") ?? "", admin.id);
    return json({
      uploadId: meta.uploadId,
      filename: meta.filename,
      size: meta.size,
      chunkSize: meta.chunkSize,
      totalChunks: meta.totalChunks,
      received: await receivedChunks(meta),
    });
  });
}
