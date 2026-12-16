import { initUpload } from "@/lib/storage";
import { adminRoute, json, readJson } from "../_lib/http";

/** POST {filename, size, mime} -> {uploadId, chunkSize, totalChunks}. Also sweeps uploads abandoned > 24 h. */
export async function POST(req: Request) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const body = await readJson<{ filename?: unknown; size?: unknown; mime?: unknown }>(req);
    const meta = await initUpload({ adminId: admin.id, filename: body.filename, size: body.size, mime: body.mime });
    return json({ uploadId: meta.uploadId, chunkSize: meta.chunkSize, totalChunks: meta.totalChunks, kind: meta.kind }, 201);
  });
}
