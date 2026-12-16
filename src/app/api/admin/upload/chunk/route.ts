import type { NextRequest } from "next/server";
import { readUploadMeta, writeChunk, StorageError } from "@/lib/storage";
import { adminRoute, json } from "../_lib/http";

/**
 * PUT /api/admin/upload/chunk?uploadId=&index=  (raw body, application/octet-stream)
 * The body is streamed straight to disk at the chunk's offset; never buffered in memory.
 */
export async function PUT(req: NextRequest) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const sp = req.nextUrl.searchParams;
    const uploadId = sp.get("uploadId") ?? "";
    const idxRaw = sp.get("index") ?? "";
    if (!/^\d{1,6}$/.test(idxRaw)) {
      await req.body?.cancel().catch(() => {});
      throw new StorageError("Missing or invalid chunk index", 400, "bad_index");
    }
    let meta;
    try {
      meta = await readUploadMeta(uploadId, admin.id);
    } catch (e) {
      await req.body?.cancel().catch(() => {});
      throw e;
    }
    const r = await writeChunk(meta, Number(idxRaw), req.body, req.headers.get("content-length"));
    return json({ ok: true, index: Number(idxRaw), already: r.already, received: r.received, totalChunks: meta.totalChunks });
  });
}
