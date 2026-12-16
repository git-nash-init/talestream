import { cancelUpload, readUploadMeta } from "@/lib/storage";
import { adminRoute, json, readJson } from "../_lib/http";

/** POST {uploadId} -> deletes the in-progress upload and its temp data. */
export async function POST(req: Request) {
  return adminRoute(req, { mutate: true }, async (admin) => {
    const { uploadId } = await readJson<{ uploadId?: unknown }>(req);
    try {
      const meta = await readUploadMeta(typeof uploadId === "string" ? uploadId : "", admin.id);
      await cancelUpload(meta);
    } catch {
      /* already gone: cancelling is idempotent */
    }
    return json({ ok: true });
  });
}
