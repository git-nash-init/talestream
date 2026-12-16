"use server";
import { getShow, listEpisodes } from "@/lib/catalog";
import type { ShowDTO } from "@/lib/db/types";

export interface ResolvedShow {
  show: ShowDTO;
  /** present when the caller asked about a specific episode (Continue Watching, History) */
  episode?: { number: number; title: string; durationSec: number };
}

/**
 * My Space keeps slugs on the device (and mirrors them to the account); this turns slugs back into
 * catalog entries. The catalog is server-only, so the client asks here. Capped and validated.
 */
export async function resolveShows(items: { slug: string; episode?: number }[]): Promise<ResolvedShow[]> {
  if (!Array.isArray(items)) return [];
  const clean = items
    .filter((i) => i && typeof i.slug === "string" && i.slug.length > 0 && i.slug.length <= 160)
    .slice(0, 60);
  const out = await Promise.all(
    clean.map(async (i): Promise<ResolvedShow | null> => {
      const show = await getShow(i.slug).catch(() => null);
      if (!show) return null;
      if (typeof i.episode !== "number") return { show };
      const eps = await listEpisodes(i.slug).catch(() => []);
      const ep = eps.find((e) => e.number === i.episode);
      return { show, episode: ep ? { number: ep.number, title: ep.title, durationSec: ep.durationSec } : undefined };
    }),
  );
  return out.filter((r): r is ResolvedShow => r !== null);
}
