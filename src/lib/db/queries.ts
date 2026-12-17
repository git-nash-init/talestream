/**
 * Catalog + viewer-activity queries (server only). Parameterised SQL only.
 *
 * Public catalog reads are wrapped in "use cache" with tags:
 *   "shows" (every show/episode read), "show:<slug>" (one show), "genres".
 * Invalidate with revalidateCatalog() from ./cache after any admin write.
 * Reads with includeDrafts bypass the cache (admin only).
 * If the database is down or not configured, reads log once and return empty results
 * with a short cache life, so pages render instead of crashing.
 */
import { cacheLife, cacheTag } from "next/cache";
import { exec, isDbConfigured, query, queryOne } from "./pool";
import type { EpisodeDTO, ShowDTO, ShowFilter } from "./types";
import type { Show } from "../types";

// ---------------------------------------------------------------- helpers

const KINDS = new Set<Show["kind"]>(["original", "tv", "byte"]);
const SEP = "\n"; // genre separator inside GROUP_CONCAT (genre names never contain newlines)

/** Cache profile for successful catalog reads; tags handle on-demand invalidation. */
const OK_LIFE = "hours" as const;
/** Short life after a DB failure: retried within a minute, still prerender-safe (expire >= 5 min). */
const ERR_LIFE = { stale: 60, revalidate: 60, expire: 300 };

/** Called inside a "use cache" scope after a read that did not throw. */
function settleLife() {
  if (isDbConfigured) cacheLife(OK_LIFE);
  else cacheLife(ERR_LIFE);
}

function logDbError(where: string, e: unknown) {
  const code = (e as { code?: string })?.code;
  const msg = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "unknown";
  console.error(`[db] ${where} failed${code ? ` (${code})` : ""}: ${msg}`);
}

function clampInt(v: unknown, min: number, max: number, dflt: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}

function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v.includes("T") ? v : v.replace(" ", "T") + "Z");
    return Number.isNaN(+d) ? new Date(0).toISOString() : d.toISOString();
  }
  return new Date(0).toISOString();
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function validId(v: unknown): number | null {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

interface ShowRow {
  id: number;
  slug: string;
  title: string;
  description: string;
  kind: Show["kind"];
  language: string;
  rating: string | number;
  plays: number;
  is_free: number;
  is_new: number;
  hue: number;
  episode_minutes: number;
  cover_media_id: number | null;
  status: "draft" | "published";
  created_at: Date | string;
  episode_count: number;
  genre_list: string | null;
  hero_focus_x: number | null;
  hero_focus_y: number | null;
  hero_fit: string | null;
  hero_zoom: number | null;
  /** "id,video_w,video_h,crop_x,crop_y,crop_w,crop_h" of the preview clip (NULL parts when unmeasured) */
  preview_info: string | null;
}

/** Columns for a ShowDTO. `drafts` only changes which episodes are counted. */
function showColumns(drafts: boolean): string {
  return `s.id, s.slug, s.title, s.description, s.kind, s.language, s.rating, s.plays, s.is_free,
    s.is_new, s.hue, s.episode_minutes, s.cover_media_id, s.status, s.created_at,
    (SELECT COUNT(*) FROM episodes e WHERE e.show_id = s.id${drafts ? "" : " AND e.status = 'published'"}) AS episode_count,
    (SELECT GROUP_CONCAT(g.name ORDER BY g.sort_order, g.name SEPARATOR '\\n')
       FROM show_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.show_id = s.id) AS genre_list,
    s.hero_focus_x, s.hero_focus_y, s.hero_fit, s.hero_zoom,
    (SELECT CONCAT_WS(',', p.id, COALESCE(p.video_w, 0), COALESCE(p.video_h, 0), COALESCE(p.crop_x, 0), COALESCE(p.crop_y, 0),
                      COALESCE(p.crop_w, 0), COALESCE(p.crop_h, 0))
       FROM episodes e JOIN media_files p ON p.derived_from_id = e.media_id AND p.kind = 'video' AND p.status = 'ready'
      WHERE e.show_id = s.id AND e.status = 'published' ORDER BY e.number, p.id DESC LIMIT 1) AS preview_info`;
}

function toShow(r: ShowRow): ShowDTO {
  const coverId = r.cover_media_id == null ? null : Number(r.cover_media_id);
  return {
    id: Number(r.id),
    slug: r.slug,
    title: r.title,
    description: r.description ?? "",
    kind: KINDS.has(r.kind) ? r.kind : "original",
    genres: r.genre_list ? r.genre_list.split(SEP).filter(Boolean) : [],
    language: r.language as Show["language"],
    episodes: Number(r.episode_count ?? 0),
    plays: Number(r.plays ?? 0),
    rating: Number(r.rating ?? 0),
    isNew: Boolean(Number(r.is_new)),
    isFree: Boolean(Number(r.is_free)),
    hue: Number(r.hue ?? 0),
    episodeMinutes: Number(r.episode_minutes ?? 0),
    coverUrl: coverId ? `/api/media/${coverId}` : null,
    status: r.status === "published" ? "published" : "draft",
    createdAt: iso(r.created_at),
    ...previewFields(r.preview_info),
    heroFocusX: r.hero_focus_x == null ? 75 : Math.min(100, Math.max(0, Number(r.hero_focus_x))),
    heroFocusY: r.hero_focus_y == null ? 40 : Math.min(100, Math.max(0, Number(r.hero_focus_y))),
    heroFit: r.hero_fit === "cover" ? "cover" : "contain",
    heroZoom: r.hero_zoom == null ? 100 : Math.min(100, Math.max(50, Number(r.hero_zoom))),
  };
}

function previewFields(info: string | null): Pick<ShowDTO, "previewUrl" | "previewPicture"> {
  if (!info) return { previewUrl: null, previewPicture: null };
  const [id, w, h, x, y, cw, ch] = info.split(",").map(Number);
  if (!id) return { previewUrl: null, previewPicture: null };
  return {
    previewUrl: `/api/media/${id}`,
    previewPicture: w && h && cw && ch ? { w, h, x: x || 0, y: y || 0, cw, ch } : null,
  };
}

interface EpisodeRow {
  id: number;
  show_id: number;
  number: number;
  title: string;
  duration_sec: number;
  is_free: number;
  media_id: number | null;
  media_kind: "audio" | "video" | "image" | null;
  status: "draft" | "published";
  processing_status: string | null;
  processing_error: string | null;
  audio_id: number | null;
  video_fit: string | null;
  video_w: number | null;
  video_h: number | null;
  crop_x: number | null;
  crop_y: number | null;
  crop_w: number | null;
  crop_h: number | null;
}

const EPISODE_SQL = `SELECT e.id, e.show_id, e.number, e.title, e.duration_sec, e.is_free, e.status, e.video_fit,
    m.id AS media_id, m.kind AS media_kind, m.processing_status, m.processing_error, a.id AS audio_id,
    m.video_w, m.video_h, m.crop_x, m.crop_y, m.crop_w, m.crop_h
  FROM episodes e
  LEFT JOIN media_files m ON m.id = e.media_id AND m.status = 'ready' AND m.kind IN ('audio','video')
  LEFT JOIN media_files a ON a.id = e.audio_media_id AND a.status = 'ready' AND a.kind = 'audio'`;

const PROCESSING = new Set<EpisodeDTO["processing"]>(["none", "queued", "processing", "ready", "failed"]);

function toEpisode(r: EpisodeRow): EpisodeDTO {
  const kind = r.media_kind === "audio" || r.media_kind === "video" ? r.media_kind : null;
  const mediaId = kind && r.media_id != null ? Number(r.media_id) : null;
  const ps = String(r.processing_status ?? "none") as EpisodeDTO["processing"];
  const processing = kind === "video" && PROCESSING.has(ps) ? ps : "none";
  const hasPic = kind === "video" && r.video_w && r.video_h && r.crop_w && r.crop_h;
  return {
    videoFit: r.video_fit === "fill" ? "fill" : "fit",
    picture: hasPic
      ? { w: Number(r.video_w), h: Number(r.video_h), x: Number(r.crop_x ?? 0), y: Number(r.crop_y ?? 0), cw: Number(r.crop_w), ch: Number(r.crop_h) }
      : null,
    audioMediaId: kind === "audio" ? mediaId : kind === "video" && r.audio_id != null ? Number(r.audio_id) : null,
    processing,
    processingError: processing === "failed" ? (r.processing_error ?? null) : null,
    id: Number(r.id),
    showId: Number(r.show_id),
    number: Number(r.number),
    title: r.title,
    durationSec: Number(r.duration_sec ?? 0),
    isFree: Boolean(Number(r.is_free)),
    mediaId,
    mediaKind: kind,
    status: r.status === "published" ? "published" : "draft",
  };
}

// ---------------------------------------------------------------- uncached core

async function listShowsRaw(f: ShowFilter): Promise<ShowDTO[]> {
  if (!isDbConfigured) return [];
  const drafts = Boolean(f.includeDrafts);
  const where: string[] = [];
  const params: unknown[] = [];

  if (!drafts) where.push(`s.status = 'published' AND s.kind <> 'audiobook'`);
  if (f.kind && KINDS.has(f.kind)) {
    where.push(`s.kind = ?`);
    params.push(f.kind);
  }
  if (f.language && typeof f.language === "string") {
    where.push(`s.language = ?`);
    params.push(f.language.slice(0, 20));
  }
  if (f.genre && typeof f.genre === "string") {
    where.push(`EXISTS (SELECT 1 FROM show_genres sg JOIN genres g ON g.id = sg.genre_id
                         WHERE sg.show_id = s.id AND (g.name = ? OR g.slug = ?))`);
    const g = f.genre.slice(0, 80);
    params.push(g, g);
  }
  const q = typeof f.q === "string" ? f.q.trim().slice(0, 80) : "";
  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.push(`(s.title LIKE ? OR s.description LIKE ? OR EXISTS (
        SELECT 1 FROM show_genres sg2 JOIN genres g2 ON g2.id = sg2.genre_id
         WHERE sg2.show_id = s.id AND g2.name LIKE ?))`);
    params.push(like, like, like);
  }

  let order: string;
  const orderParams: unknown[] = [];
  if (f.sort === "new") order = `s.is_new DESC, s.created_at DESC, s.id DESC`;
  else if (f.sort === "rating") order = `s.rating DESC, s.plays DESC, s.id DESC`;
  else if (q && !f.sort) {
    // Search relevance: title prefix, then title contains, then popularity.
    order = `(s.title LIKE ?) DESC, (s.title LIKE ?) DESC, s.plays DESC, s.id DESC`;
    orderParams.push(`${escapeLike(q)}%`, `%${escapeLike(q)}%`);
  } else order = `s.plays DESC, s.id DESC`;

  const limit = clampInt(f.limit, 1, 200, 200);
  const offset = clampInt(f.offset, 0, 100_000, 0);

  const sql = `SELECT ${showColumns(drafts)} FROM shows s
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY ${order} LIMIT ? OFFSET ?`;
  const rows = await query<ShowRow>(sql, [...params, ...orderParams, limit, offset]);
  return rows.map(toShow);
}

async function showBySlugRaw(slug: string, drafts: boolean): Promise<ShowDTO | null> {
  if (!isDbConfigured || typeof slug !== "string" || !slug || slug.length > 160) return null;
  const row = await queryOne<ShowRow>(
    `SELECT ${showColumns(drafts)} FROM shows s WHERE s.slug = ?${drafts ? "" : " AND s.status = 'published' AND s.kind <> 'audiobook'"} LIMIT 1`,
    [slug],
  );
  return row ? toShow(row) : null;
}

async function showByIdRaw(id: number, drafts: boolean): Promise<ShowDTO | null> {
  const n = validId(id);
  if (!isDbConfigured || !n) return null;
  const row = await queryOne<ShowRow>(
    `SELECT ${showColumns(drafts)} FROM shows s WHERE s.id = ?${drafts ? "" : " AND s.status = 'published' AND s.kind <> 'audiobook'"} LIMIT 1`,
    [n],
  );
  return row ? toShow(row) : null;
}

async function episodesRaw(showId: number, drafts: boolean): Promise<EpisodeDTO[]> {
  const n = validId(showId);
  if (!isDbConfigured || !n) return [];
  const rows = await query<EpisodeRow>(
    drafts
      ? `${EPISODE_SQL} WHERE e.show_id = ? ORDER BY e.number ASC`
      : `${EPISODE_SQL} JOIN shows s ON s.id = e.show_id
          WHERE e.show_id = ? AND e.status = 'published' AND s.status = 'published' AND s.kind <> 'audiobook' ORDER BY e.number ASC`,
    [n],
  );
  return rows.map(toEpisode);
}

async function episodeRaw(showId: number, number: number, drafts: boolean): Promise<EpisodeDTO | null> {
  const n = validId(showId);
  const num = validId(number);
  if (!isDbConfigured || !n || !num) return null;
  const row = await queryOne<EpisodeRow>(
    drafts
      ? `${EPISODE_SQL} WHERE e.show_id = ? AND e.number = ? LIMIT 1`
      : `${EPISODE_SQL} JOIN shows s ON s.id = e.show_id
          WHERE e.show_id = ? AND e.number = ? AND e.status = 'published' AND s.status = 'published' AND s.kind <> 'audiobook' LIMIT 1`,
    [n, num],
  );
  return row ? toEpisode(row) : null;
}

// ---------------------------------------------------------------- cached wrappers

async function cachedListShows(f: ShowFilter): Promise<ShowDTO[]> {
  "use cache";
  cacheTag("shows");
  try {
    const r = await listShowsRaw(f);
    settleLife();
    return r;
  } catch (e) {
    logDbError("listShows", e);
    cacheLife(ERR_LIFE);
    return [];
  }
}

async function cachedShowBySlug(slug: string): Promise<ShowDTO | null> {
  "use cache";
  cacheTag("shows", `show:${slug}`.slice(0, 250));
  try {
    const r = await showBySlugRaw(slug, false);
    settleLife();
    return r;
  } catch (e) {
    logDbError("getShowBySlug", e);
    cacheLife(ERR_LIFE);
    return null;
  }
}

async function cachedShowById(id: number): Promise<ShowDTO | null> {
  "use cache";
  cacheTag("shows");
  try {
    const r = await showByIdRaw(id, false);
    if (r) cacheTag(`show:${r.slug}`);
    settleLife();
    return r;
  } catch (e) {
    logDbError("getShowById", e);
    cacheLife(ERR_LIFE);
    return null;
  }
}

async function cachedEpisodes(showId: number): Promise<EpisodeDTO[]> {
  "use cache";
  cacheTag("shows");
  try {
    const r = await episodesRaw(showId, false);
    settleLife();
    return r;
  } catch (e) {
    logDbError("listEpisodes", e);
    cacheLife(ERR_LIFE);
    return [];
  }
}

async function cachedEpisode(showId: number, number: number): Promise<EpisodeDTO | null> {
  "use cache";
  cacheTag("shows");
  try {
    const r = await episodeRaw(showId, number, false);
    settleLife();
    return r;
  } catch (e) {
    logDbError("getEpisode", e);
    cacheLife(ERR_LIFE);
    return null;
  }
}

// ---------------------------------------------------------------- public catalog API

/** Normalise a filter into a plain, serialisable object so equal filters share a cache key. */
function normFilter(f: ShowFilter): ShowFilter {
  const out: ShowFilter = {};
  if (f.kind) out.kind = f.kind;
  if (f.genre) out.genre = String(f.genre);
  if (f.language) out.language = String(f.language);
  if (f.q && String(f.q).trim()) out.q = String(f.q).trim().toLowerCase().slice(0, 80);
  if (f.sort) out.sort = f.sort;
  if (f.limit != null) out.limit = clampInt(f.limit, 1, 200, 200);
  if (f.offset) out.offset = clampInt(f.offset, 0, 100_000, 0);
  return out;
}

export async function listShows(f: ShowFilter = {}): Promise<ShowDTO[]> {
  if (f.includeDrafts) {
    try {
      return await listShowsRaw({ ...normFilter(f), includeDrafts: true });
    } catch (e) {
      logDbError("listShows(drafts)", e);
      return [];
    }
  }
  return cachedListShows(normFilter(f));
}

export async function getShowBySlug(slug: string, opts: { includeDrafts?: boolean } = {}): Promise<ShowDTO | null> {
  if (typeof slug !== "string" || !slug || slug.length > 160) return null;
  if (opts.includeDrafts) {
    try {
      return await showBySlugRaw(slug, true);
    } catch (e) {
      logDbError("getShowBySlug(drafts)", e);
      return null;
    }
  }
  return cachedShowBySlug(slug);
}

/** Published show by id. `includeDrafts` (admin/media code only) bypasses the cache. */
export async function getShowById(id: number, opts: { includeDrafts?: boolean } = {}): Promise<ShowDTO | null> {
  const n = validId(id);
  if (!n) return null;
  if (opts.includeDrafts) {
    try {
      return await showByIdRaw(n, true);
    } catch (e) {
      logDbError("getShowById(drafts)", e);
      return null;
    }
  }
  return cachedShowById(n);
}

export async function listEpisodes(showId: number, opts: { includeDrafts?: boolean } = {}): Promise<EpisodeDTO[]> {
  const n = validId(showId);
  if (!n) return [];
  if (opts.includeDrafts) {
    try {
      return await episodesRaw(n, true);
    } catch (e) {
      logDbError("listEpisodes(drafts)", e);
      return [];
    }
  }
  return cachedEpisodes(n);
}

/** Published episode of a published show. `includeDrafts` (admin/media code only) bypasses the cache. */
export async function getEpisode(
  showId: number,
  number: number,
  opts: { includeDrafts?: boolean } = {},
): Promise<EpisodeDTO | null> {
  const n = validId(showId);
  const num = validId(number);
  if (!n || !num) return null;
  if (opts.includeDrafts) {
    try {
      return await episodeRaw(n, num, true);
    } catch (e) {
      logDbError("getEpisode(drafts)", e);
      return null;
    }
  }
  return cachedEpisode(n, num);
}

/** All genres with the number of published shows in each. */
export async function listGenres(): Promise<{ id: number; name: string; slug: string; count: number }[]> {
  "use cache";
  cacheTag("genres", "shows");
  if (!isDbConfigured) {
    cacheLife(ERR_LIFE);
    return [];
  }
  try {
    const rows = await query<{ id: number; name: string; slug: string; count: number }>(
      `SELECT g.id, g.name, g.slug,
              (SELECT COUNT(*) FROM show_genres sg JOIN shows s ON s.id = sg.show_id
                WHERE sg.genre_id = g.id AND s.status = 'published' AND s.kind <> 'audiobook') AS count
         FROM genres g ORDER BY g.sort_order ASC, g.name ASC`,
    );
    cacheLife(OK_LIFE);
    return rows.map((r) => ({ id: Number(r.id), name: r.name, slug: r.slug, count: Number(r.count ?? 0) }));
  } catch (e) {
    logDbError("listGenres", e);
    cacheLife(ERR_LIFE);
    return [];
  }
}

/** Genres that have an uploaded cover image: { "<genre name, lower-case>": "/api/media/<id>" }. */
export async function listGenreCovers(): Promise<Record<string, string>> {
  "use cache";
  cacheTag("genres");
  if (!isDbConfigured) {
    cacheLife(ERR_LIFE);
    return {};
  }
  try {
    const rows = await query<{ name: string; cover_media_id: number }>(
      `SELECT g.name, g.cover_media_id FROM genres g
         JOIN media_files m ON m.id = g.cover_media_id AND m.status = 'ready'
        WHERE g.cover_media_id IS NOT NULL`,
    );
    cacheLife(OK_LIFE);
    const out: Record<string, string> = {};
    for (const r of rows) out[r.name.toLowerCase()] = `/api/media/${Number(r.cover_media_id)}`;
    return out;
  } catch (e) {
    logDbError("listGenreCovers", e);
    cacheLife(ERR_LIFE);
    return {};
  }
}

/** Uploaded site images (page banners): { "<slot>": "/api/media/<id>" }. Slots without an upload are absent. */
export async function listSiteImages(): Promise<Record<string, string>> {
  "use cache";
  cacheTag("site-images");
  if (!isDbConfigured) {
    cacheLife(ERR_LIFE);
    return {};
  }
  try {
    const rows = await query<{ slot: string; media_id: number }>(
      `SELECT si.slot, si.media_id FROM site_images si
         JOIN media_files m ON m.id = si.media_id AND m.status = 'ready'
        WHERE si.media_id IS NOT NULL`,
    );
    cacheLife(OK_LIFE);
    const out: Record<string, string> = {};
    for (const r of rows) out[r.slot] = `/api/media/${Number(r.media_id)}`;
    return out;
  } catch (e) {
    logDbError("listSiteImages", e);
    cacheLife(ERR_LIFE);
    return {};
  }
}

export async function topShows(n = 10): Promise<ShowDTO[]> {
  return listShows({ sort: "popular", limit: clampInt(n, 1, 100, 10) });
}

export async function newShows(n = 20): Promise<ShowDTO[]> {
  return listShows({ sort: "new", limit: clampInt(n, 1, 100, 20) });
}

/** Published shows ranked by shared genres, then same kind, then popularity. */
export async function similarShows(showId: number, n = 8): Promise<ShowDTO[]> {
  "use cache";
  cacheTag("shows");
  const id = validId(showId);
  const limit = clampInt(n, 1, 50, 8);
  if (!isDbConfigured || !id) {
    settleLife();
    return [];
  }
  try {
    const rows = await query<ShowRow>(
      `SELECT ${showColumns(false)},
              (SELECT COUNT(*) FROM show_genres a JOIN show_genres b ON b.genre_id = a.genre_id
                WHERE a.show_id = s.id AND b.show_id = ?) AS shared
         FROM shows s
        WHERE s.status = 'published' AND s.kind <> 'audiobook' AND s.id <> ?
        ORDER BY shared DESC, (s.kind = (SELECT kind FROM shows WHERE id = ?)) DESC, s.plays DESC, s.id DESC
        LIMIT ?`,
      [id, id, id, limit],
    );
    cacheLife(OK_LIFE);
    return rows.map(toShow);
  } catch (e) {
    logDbError("similarShows", e);
    cacheLife(ERR_LIFE);
    return [];
  }
}

/** Text search over published shows (title, description, genre names). */
export async function searchShows(q: string, limit = 40): Promise<ShowDTO[]> {
  const term = typeof q === "string" ? q.trim() : "";
  if (!term) return [];
  return listShows({ q: term, limit: clampInt(limit, 1, 100, 40) });
}

/** Count a play (not cached, not revalidated: counts refresh with the catalog cache life). */
export async function incrementPlays(showId: number): Promise<void> {
  const id = validId(showId);
  if (!isDbConfigured || !id) return;
  try {
    await exec(`UPDATE shows SET plays = plays + 1 WHERE id = ? AND status = 'published'`, [id]);
  } catch (e) {
    logDbError("incrementPlays", e);
  }
}

// ---------------------------------------------------------------- viewer activity (never cached)

export async function getProgress(
  userId: number,
  showId: number,
): Promise<{ episodeNumber: number; positionSec: number; updatedAt: string } | null> {
  const u = validId(userId);
  const s = validId(showId);
  if (!isDbConfigured || !u || !s) return null;
  const row = await queryOne<{ episode_number: number; position_sec: number; updated_at: Date | string }>(
    `SELECT episode_number, position_sec, updated_at FROM progress WHERE user_id = ? AND show_id = ? LIMIT 1`,
    [u, s],
  );
  return row
    ? { episodeNumber: Number(row.episode_number), positionSec: Number(row.position_sec), updatedAt: iso(row.updated_at) }
    : null;
}

export async function setProgress(userId: number, showId: number, episode: number, positionSec: number): Promise<void> {
  const u = validId(userId);
  const s = validId(showId);
  const ep = clampInt(episode, 1, 100_000, 1);
  const pos = clampInt(positionSec, 0, 7 * 24 * 3600, 0);
  if (!isDbConfigured || !u || !s) return;
  await exec(
    `INSERT INTO progress (user_id, show_id, episode_number, position_sec) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE episode_number = VALUES(episode_number), position_sec = VALUES(position_sec),
       updated_at = CURRENT_TIMESTAMP`,
    [u, s, ep, pos],
  );
}

export async function listContinueWatching(
  userId: number,
  limit = 20,
): Promise<{ show: ShowDTO; episodeNumber: number; positionSec: number; updatedAt: string }[]> {
  const u = validId(userId);
  if (!isDbConfigured || !u) return [];
  const rows = await query<ShowRow & { p_episode: number; p_position: number; p_updated: Date | string }>(
    `SELECT ${showColumns(false)}, p.episode_number AS p_episode, p.position_sec AS p_position, p.updated_at AS p_updated
       FROM progress p JOIN shows s ON s.id = p.show_id
      WHERE p.user_id = ? AND s.status = 'published' AND s.kind <> 'audiobook'
      ORDER BY p.updated_at DESC LIMIT ?`,
    [u, clampInt(limit, 1, 100, 20)],
  );
  return rows.map((r) => ({
    show: toShow(r),
    episodeNumber: Number(r.p_episode),
    positionSec: Number(r.p_position),
    updatedAt: iso(r.p_updated),
  }));
}

async function toggle(table: "likes" | "saves", userId: number, showId: number): Promise<boolean> {
  const u = validId(userId);
  const s = validId(showId);
  if (!isDbConfigured || !u || !s) throw new Error("invalid toggle");
  const del = await exec(`DELETE FROM ${table} WHERE user_id = ? AND show_id = ?`, [u, s]);
  if (del.affectedRows > 0) return false;
  await exec(`INSERT IGNORE INTO ${table} (user_id, show_id) VALUES (?, ?)`, [u, s]);
  return true;
}

/** Returns the new state: true = liked. */
export async function toggleLike(userId: number, showId: number): Promise<boolean> {
  return toggle("likes", userId, showId);
}

/** Returns the new state: true = saved. */
export async function toggleSave(userId: number, showId: number): Promise<boolean> {
  return toggle("saves", userId, showId);
}

async function listJoined(table: "likes" | "saves", userId: number): Promise<ShowDTO[]> {
  const u = validId(userId);
  if (!isDbConfigured || !u) return [];
  const rows = await query<ShowRow>(
    `SELECT ${showColumns(false)} FROM ${table} x JOIN shows s ON s.id = x.show_id
      WHERE x.user_id = ? AND s.status = 'published' AND s.kind <> 'audiobook' ORDER BY x.created_at DESC LIMIT 500`,
    [u],
  );
  return rows.map(toShow);
}

export async function listLiked(userId: number): Promise<ShowDTO[]> {
  return listJoined("likes", userId);
}

export async function listSaved(userId: number): Promise<ShowDTO[]> {
  return listJoined("saves", userId);
}
