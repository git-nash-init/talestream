import type { NextRequest } from "next/server";
import { listMedia } from "@/lib/db/media";
import { revalidateCatalog } from "@/lib/db/cache";
import { takePendingRevalidations } from "@/lib/video/queue";
import { adminRoute, json } from "../upload/_lib/http";

/** GET /api/admin/media?q=&kind=audio|video|image&limit=&offset= -> {items: MediaDTO[], total} */
export async function GET(req: NextRequest) {
  return adminRoute(req, { mutate: false }, async () => {
    // Finished video jobs cannot revalidate the catalog themselves (no request scope).
    for (const s of takePendingRevalidations()) revalidateCatalog(s);
    const sp = req.nextUrl.searchParams;
    const out = await listMedia({
      q: sp.get("q") ?? undefined,
      kind: sp.get("kind") ?? undefined,
      limit: Number(sp.get("limit") ?? 50),
      offset: Number(sp.get("offset") ?? 0),
    });
    return json(out);
  });
}
