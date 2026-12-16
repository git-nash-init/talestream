/**
 * Catalog facade. Pages and server components read the catalog ONLY through this module.
 * With a configured database (production) it reads MySQL through ./db/queries.ts.
 * Without DB_* env vars (local preview) it falls back to the sample data in ./data.ts so pages still render.
 */
import { SHOWS, GENRES, episodesFor as mockEpisodes } from "./data";
import { isDbConfigured } from "./db/pool";
import * as q from "./db/queries";
import type { Episode } from "./types";
import type { EpisodeDTO, ShowDTO, ShowFilter } from "./db/types";

// Sample data is for local preview only: in production we always read the database
// (queries return empty lists, never sample titles, if it is briefly unreachable).
const useDb = isDbConfigured || process.env.NODE_ENV === "production";

export type CatalogEpisode = Episode & {
  id: number;
  mediaId: number | null;
  mediaKind: "audio" | "video" | null;
  /** Audio-only file for audio mode (derived .m4a for videos, = mediaId for audio episodes). */
  audioMediaId: number | null;
  /** Processing state of the episode's video file ("none" for audio / no media). */
  processing: EpisodeDTO["processing"];
  processingError: string | null;
  /** how the player frames the video: whole picture ("fit") or cropped to fill ("fill") */
  videoFit?: EpisodeDTO["videoFit"];
  /** video size + detected picture area, when the pipeline has measured it */
  picture?: EpisodeDTO["picture"];
};

// ---------- sample data (local preview only) ----------
const asDTO = (s: (typeof SHOWS)[number], i: number): ShowDTO => ({
  ...s,
  id: i + 1,
  coverUrl: null,
  status: "published",
  createdAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
});
const SAMPLE: ShowDTO[] = SHOWS.map(asDTO);

function sampleList(f: ShowFilter): ShowDTO[] {
  let out = SAMPLE.filter(
    (s) =>
      (!f.kind || s.kind === f.kind) &&
      (!f.language || s.language.toLowerCase() === f.language.toLowerCase()) &&
      (!f.genre || s.genres.some((g) => g.toLowerCase() === f.genre!.toLowerCase())) &&
      (!f.q || `${s.title} ${s.description}`.toLowerCase().includes(f.q.toLowerCase())),
  );
  if (f.sort === "new") out = [...out].sort((a, b) => +b.isNew - +a.isNew || b.id - a.id);
  else if (f.sort === "rating") out = [...out].sort((a, b) => b.rating - a.rating);
  else out = [...out].sort((a, b) => b.plays - a.plays);
  const start = f.offset ?? 0;
  return out.slice(start, f.limit ? start + f.limit : undefined);
}

// ---------- public API ----------
export async function listShows(f: ShowFilter = {}): Promise<ShowDTO[]> {
  return useDb ? q.listShows(f) : sampleList(f);
}
export async function getShow(slug: string): Promise<ShowDTO | null> {
  return useDb ? q.getShowBySlug(slug) : (SAMPLE.find((s) => s.slug === slug) ?? null);
}
export async function topShows(n = 10): Promise<ShowDTO[]> {
  return useDb ? q.topShows(n) : sampleList({ sort: "popular", limit: n });
}
export async function newShows(n = 20): Promise<ShowDTO[]> {
  return useDb ? q.newShows(n) : sampleList({ sort: "new" }).filter((s) => s.isNew).slice(0, n);
}
export async function similarShows(slug: string, n = 8): Promise<ShowDTO[]> {
  const s = await getShow(slug);
  if (!s) return [];
  if (useDb) return q.similarShows(s.id, n);
  return SAMPLE.filter((x) => x.slug !== slug && x.genres.some((g) => s.genres.includes(g))).slice(0, n);
}
export async function searchShows(term: string, limit = 40): Promise<ShowDTO[]> {
  return useDb ? q.searchShows(term, limit) : sampleList({ q: term, limit });
}
export async function listGenres(): Promise<string[]> {
  if (!useDb) return GENRES;
  const rows = await q.listGenres();
  return rows.map((g) => g.name);
}
/** Uploaded genre cover images, keyed by lower-case genre name. Empty when none are set. */
export async function listGenreCovers(): Promise<Record<string, string>> {
  return useDb ? q.listGenreCovers() : {};
}
/** Admin-uploaded page banners keyed by slot (see src/lib/siteImages.ts). Empty when none are set. */
export async function listSiteImages(): Promise<Record<string, string>> {
  return useDb ? q.listSiteImages() : {};
}
export async function listEpisodes(slug: string): Promise<CatalogEpisode[]> {
  const s = await getShow(slug);
  if (!s) return [];
  if (useDb) {
    const eps = await q.listEpisodes(s.id);
    return eps.map((e) => ({
      id: e.id,
      showSlug: slug,
      number: e.number,
      title: e.title,
      durationSec: e.durationSec,
      isFree: e.isFree,
      mediaId: e.mediaId,
      mediaKind: e.mediaKind,
      audioMediaId: e.audioMediaId,
      processing: e.processing,
      processingError: e.processingError,
      videoFit: e.videoFit,
      picture: e.picture,
    }));
  }
  return mockEpisodes(s).map((e, i) => ({
    ...e,
    id: s.id * 1000 + i,
    mediaId: null,
    mediaKind: null,
    audioMediaId: null,
    processing: "none" as const,
    processingError: null,
  }));
}
