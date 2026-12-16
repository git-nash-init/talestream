import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { isSameOrigin, json, readJson } from "@/lib/auth/request";
import { getShowBySlug, listLiked, listSaved, toggleLike, toggleSave } from "@/lib/db/queries";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,159}$/;

/** GET /api/me/library -> {liked: ShowDTO[], saved: ShowDTO[]} */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in required" }, 401);
  try {
    const [liked, saved] = await Promise.all([listLiked(viewer.id), listSaved(viewer.id)]);
    return json({ liked, saved }, 200, { Vary: "Cookie" });
  } catch {
    console.error("[api/me/library] list failed");
    return json({ error: "Could not load library" }, 500);
  }
}

/** POST /api/me/library {slug, action:"like"|"save"} -> {on:boolean} */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in required" }, 401);

  const body = await readJson<{ slug?: unknown; action?: unknown }>(req);
  const slug = typeof body?.slug === "string" ? body.slug : "";
  const action = body?.action;
  if (!SLUG_RE.test(slug) || (action !== "like" && action !== "save")) {
    return json({ error: "Invalid request" }, 400);
  }

  try {
    const show = await getShowBySlug(slug);
    if (!show) return json({ error: "Not found" }, 404);
    const on = action === "like" ? await toggleLike(viewer.id, show.id) : await toggleSave(viewer.id, show.id);
    return json({ on });
  } catch {
    console.error("[api/me/library] toggle failed");
    return json({ error: "Could not update library" }, 500);
  }
}
