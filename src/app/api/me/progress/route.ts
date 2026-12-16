import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { isSameOrigin, json, readJson } from "@/lib/auth/request";
import { getShowBySlug, setProgress } from "@/lib/db/queries";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,159}$/;

/** POST /api/me/progress {slug, episode, positionSec} -> {ok:true} */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in required" }, 401);

  const body = await readJson<{ slug?: unknown; episode?: unknown; positionSec?: unknown }>(req);
  const slug = typeof body?.slug === "string" ? body.slug : "";
  const episode = Number(body?.episode);
  const positionSec = Number(body?.positionSec);
  if (
    !SLUG_RE.test(slug) ||
    !Number.isInteger(episode) || episode < 1 || episode > 100_000 ||
    !Number.isFinite(positionSec) || positionSec < 0 || positionSec > 7 * 24 * 3600
  ) {
    return json({ error: "Invalid request" }, 400);
  }

  try {
    const show = await getShowBySlug(slug);
    if (!show) return json({ error: "Not found" }, 404);
    await setProgress(viewer.id, show.id, episode, Math.floor(positionSec));
    return json({ ok: true });
  } catch {
    console.error("[api/me/progress] save failed");
    return json({ error: "Could not save progress" }, 500);
  }
}
