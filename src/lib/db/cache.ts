/**
 * Catalog cache invalidation. Call revalidateCatalog(slug?) after ANY admin write
 * (show, episode, genre, media attach/cover). Works in Server Functions and Route Handlers.
 *
 * Tags (assigned in ./queries.ts): "shows", "show:<slug>", "genres".
 * Uses { expire: 0 } so the next request after an admin edit sees fresh data
 * (no stale-while-revalidate window).
 */
import { revalidateTag } from "next/cache";

export function revalidateCatalog(slug?: string): void {
  const now = { expire: 0 };
  try {
    revalidateTag("shows", now);
    revalidateTag("genres", now);
    revalidateTag("site-images", now);
    if (slug && typeof slug === "string") revalidateTag(`show:${slug}`.slice(0, 250), now);
  } catch (e) {
    // Outside a request scope (e.g. a script): nothing cached to invalidate.
    console.error(`[cache] revalidateCatalog failed: ${e instanceof Error ? e.message : "unknown"}`);
  }
}
