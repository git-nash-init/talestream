import type { NextRequest } from "next/server";
import { clientIp, json, rateLimit } from "@/lib/auth/request";
import { searchShows } from "@/lib/db/queries";

/** GET /api/search?q= -> {shows: ShowDTO[]} (public, lightly rate-limited: 60/min per IP) */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (!q) return json({ shows: [] });

  if (!rateLimit(`search:${clientIp(req.headers)}`, 60, 60_000)) {
    return json({ error: "Too many requests" }, 429, { "Retry-After": "60" });
  }

  try {
    const shows = await searchShows(q, 40);
    return json({ shows }, 200, { "Cache-Control": "public, max-age=30" });
  } catch {
    console.error("[api/search] failed");
    return json({ shows: [] }, 200);
  }
}
