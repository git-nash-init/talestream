/**
 * Admin data layer (server only). Every function here must be called only after requireAdmin().
 * All SQL is parameterised. Validation lives here too, so a bad value can never reach the database
 * whichever caller sends it. Validation problems throw AdminError (message is safe to show to the owner).
 */
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { exec, query, queryOne, tx } from "./pool";
import type { AdminDTO, MediaDTO } from "./types";
import { mediaUrl } from "./media";
import { slugify } from "../filenames";
import { isSiteImageSlot } from "../siteImages";
import {
  ADMIN_LANGUAGES,
  LIMITS,
  SHOW_KINDS,
  type AdminEpisode,
  type AdminGenre,
  type AdminShowDetail,
  type AdminShowRow,
  type AdminStats,
  type AdminViewer,
  type ProcessingStatus,
  type PublishStatus,
  type ShowKindValue,
} from "@/components/admin/types";

export class AdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminError";
  }
}

/* ------------------------------------------------------------------ validation helpers */

function cleanLine(v: unknown, label: string, max: number, required = true): string {
  if (typeof v !== "string") {
    if (!required) return "";
    throw new AdminError(`${label} is required.`);
  }
  const s = v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s) {
    if (!required) return "";
    throw new AdminError(`${label} is required.`);
  }
  if (s.length > max) throw new AdminError(`${label} is too long (most ${max} characters).`);
  return s;
}

function cleanText(v: unknown, label: string, max: number): string {
  if (v == null) return "";
  if (typeof v !== "string") throw new AdminError(`${label} is not valid.`);
  const s = v
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (s.length > max) throw new AdminError(`${label} is too long (most ${max} characters).`);
  return s;
}

function toId(v: unknown, label = "Item"): number {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new AdminError(`${label} was not found.`);
  return n;
}

/** Access from the admin switch, or from paid time that is still running (columns of `users`). */
const IS_PREMIUM = "(is_subscriber = 1 OR COALESCE(premium_until > UTC_TIMESTAMP(), 0))";

function toBool(v: unknown): 0 | 1 {
  return v === true || v === 1 || v === "1" || v === "true" ? 1 : 0;
}

function toStatus(v: unknown): PublishStatus {
  if (v === "draft" || v === "published") return v;
  throw new AdminError("Status must be draft or published.");
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** ASCII-only slug whatever slugify() returns (it may keep other scripts). */
export function toSlug(s: string, max = 80): string {
  let base = "";
  try {
    base = slugify(s);
  } catch {
    base = s;
  }
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

function isDup(e: unknown): boolean {
  return (e as { code?: string })?.code === "ER_DUP_ENTRY";
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v.includes("T") ? v : v.replace(" ", "T") + "Z");
    return Number.isNaN(+d) ? v : d.toISOString();
  }
  return new Date(0).toISOString();
}
function isoOrNull(v: unknown): string | null {
  return v == null ? null : iso(v);
}

function clampInt(v: number | undefined, min: number, max: number, dflt: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/* ------------------------------------------------------------------ audit */

/** Never throws: a failed audit write must not undo or hide a completed change. */
export async function writeAudit(
  actor: Pick<AdminDTO, "id"> | null,
  action: string,
  target: string | null,
  meta?: Record<string, unknown>,
): Promise<void> {
  try {
    let metaStr: string | null = null;
    if (meta) {
      metaStr = JSON.stringify(meta);
      if (metaStr.length > 4000) metaStr = metaStr.slice(0, 4000);
    }
    await exec("INSERT INTO audit_log (actor_type, actor_id, action, target, meta) VALUES (?, ?, ?, ?, ?)", [
      actor ? "admin" : "system",
      actor ? actor.id : null,
      action.slice(0, 60),
      target ? target.slice(0, 120) : null,
      metaStr,
    ]);
  } catch (e) {
    console.error("[admin] audit write failed", e);
  }
}

/* ------------------------------------------------------------------ stats */

export async function getAdminStats(): Promise<AdminStats & { recentUploads: MediaDTO[] }> {
  const [counts, storage, recent] = await Promise.all([
    queryOne<{
      shows: number;
      published_shows: number;
      episodes: number;
      media: number;
      viewers: number;
      subscribers: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM shows) AS shows,
         (SELECT COUNT(*) FROM shows WHERE status = 'published') AS published_shows,
         (SELECT COUNT(*) FROM episodes) AS episodes,
         (SELECT COUNT(*) FROM media_files WHERE status = 'ready') AS media,
         (SELECT COUNT(*) FROM users) AS viewers,
         (SELECT COUNT(*) FROM users WHERE ${IS_PREMIUM}) AS subscribers`,
    ),
    query<{ kind: "audio" | "video" | "image"; bytes: string | number }>(
      "SELECT kind, COALESCE(SUM(size_bytes), 0) AS bytes FROM media_files WHERE status = 'ready' GROUP BY kind",
    ),
    recentUploadRows(),
  ]);
  const byKind = { audio: 0, video: 0, image: 0 };
  for (const r of storage) byKind[r.kind] = Number(r.bytes) || 0;
  const pipeline = await pipelineStats();
  return {
    shows: Number(counts?.shows ?? 0),
    publishedShows: Number(counts?.published_shows ?? 0),
    episodes: Number(counts?.episodes ?? 0),
    mediaCount: Number(counts?.media ?? 0),
    viewers: Number(counts?.viewers ?? 0),
    subscribers: Number(counts?.subscribers ?? 0),
    storageBytes: byKind.audio + byKind.video + byKind.image,
    storageByKind: byKind,
    derivedAudioBytes: pipeline.derivedAudioBytes,
    processing: pipeline.processing,
    recentUploads: recent.map(mediaRowToDTO),
  };
}

/**
 * Pipeline numbers come from columns added by migration 003. Any failure (most likely "unknown column"
 * before the migration has run) yields zeros, so the dashboard never breaks because of them.
 */
async function pipelineStats(): Promise<{
  processing: { queued: number; processing: number; failed: number };
  derivedAudioBytes: number;
}> {
  const zero = { processing: { queued: 0, processing: 0, failed: 0 }, derivedAudioBytes: 0 };
  if (!pipelineColumnsExpected()) return zero;
  try {
    const row = await queryOne<{ queued: number; processing: number; failed: number; derived_bytes: string | number }>(
      `SELECT
         (SELECT COUNT(*) FROM media_files WHERE status <> 'deleted' AND processing_status = 'queued') AS queued,
         (SELECT COUNT(*) FROM media_files WHERE status <> 'deleted' AND processing_status = 'processing') AS processing,
         (SELECT COUNT(*) FROM media_files WHERE status <> 'deleted' AND processing_status = 'failed') AS failed,
         (SELECT COALESCE(SUM(size_bytes), 0) FROM media_files WHERE status = 'ready' AND derived_from_id IS NOT NULL) AS derived_bytes`,
    );
    return {
      processing: {
        queued: Number(row?.queued ?? 0),
        processing: Number(row?.processing ?? 0),
        failed: Number(row?.failed ?? 0),
      },
      derivedAudioBytes: Number(row?.derived_bytes ?? 0) || 0,
    };
  } catch (e) {
    if (isMissingColumn(e)) notePipelineMissing();
    else console.error("[admin] pipeline stats failed", e);
    return zero;
  }
}

/** Latest uploads, hiding the audio-only copies the pipeline makes (they are listed under their video in the library). */
async function recentUploadRows(): Promise<MediaRow[]> {
  const cols = "id, kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, status, created_at";
  if (pipelineColumnsExpected()) {
    try {
      return await query<MediaRow>(
        `SELECT ${cols}, processing_status, processing_error, derived_from_id
           FROM media_files WHERE status = 'ready' AND derived_from_id IS NULL ORDER BY created_at DESC, id DESC LIMIT 8`,
      );
    } catch (e) {
      if (!isMissingColumn(e)) throw e;
      notePipelineMissing();
    }
  }
  return query<MediaRow>(`SELECT ${cols} FROM media_files WHERE status = 'ready' ORDER BY created_at DESC, id DESC LIMIT 8`);
}

interface MediaRow {
  id: number;
  kind: "audio" | "video" | "image";
  original_name: string;
  stored_name: string;
  rel_path: string;
  mime: string;
  size_bytes: number | string;
  duration_sec: number | null;
  status: "uploading" | "ready" | "deleted";
  created_at: Date | string;
  processing_status?: ProcessingStatus | null;
  processing_error?: string | null;
  derived_from_id?: number | null;
}

function mediaRowToDTO(r: MediaRow): MediaDTO {
  // Built as a variable (not a literal) so the extra pipeline fields type-check whether or not MediaDTO declares them yet.
  const dto = {
    id: r.id,
    kind: r.kind,
    originalName: r.original_name,
    storedName: r.stored_name,
    relPath: r.rel_path,
    mime: r.mime,
    sizeBytes: Number(r.size_bytes) || 0,
    durationSec: r.duration_sec == null ? null : Number(r.duration_sec),
    status: r.status,
    createdAt: iso(r.created_at),
    processingStatus: toProcessing(r.processing_status),
    processingError: r.processing_error ?? null,
    derivedFromId: r.derived_from_id == null ? null : Number(r.derived_from_id),
  };
  return dto as MediaDTO;
}

/* ------------------------------------------------------------------ shows */

interface ShowRow {
  id: number;
  slug: string;
  title: string;
  description?: string;
  kind: ShowKindValue;
  language: string;
  status: PublishStatus;
  is_free: number;
  is_new: number;
  cover_media_id: number | null;
  created_at?: Date | string;
  updated_at: Date | string;
  ep_count?: number;
  ep_pub?: number;
  hero_focus_x?: number | null;
  hero_focus_y?: number | null;
  hero_fit?: string | null;
  hero_zoom?: number | null;
}

export async function listAdminShows(
  opts: { q?: string; status?: PublishStatus | ""; limit?: number; offset?: number } = {},
): Promise<{ items: AdminShowRow[]; total: number }> {
  const limit = clampInt(opts.limit, 1, 100, 20);
  const offset = clampInt(opts.offset, 0, 1_000_000, 0);
  const where: string[] = [];
  const params: unknown[] = [];
  const q = (opts.q ?? "").trim().slice(0, LIMITS.search);
  if (q) {
    where.push("(s.title LIKE ? OR s.slug LIKE ?)");
    const like = `%${escapeLike(q)}%`;
    params.push(like, like);
  }
  if (opts.status === "draft" || opts.status === "published") {
    where.push("s.status = ?");
    params.push(opts.status);
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, totalRow] = await Promise.all([
    query<ShowRow>(
      `SELECT s.id, s.slug, s.title, s.kind, s.language, s.status, s.is_free, s.is_new, s.cover_media_id, s.updated_at,
              (SELECT COUNT(*) FROM episodes e WHERE e.show_id = s.id) AS ep_count,
              (SELECT COUNT(*) FROM episodes e WHERE e.show_id = s.id AND e.status = 'published') AS ep_pub
         FROM shows s ${w}
         ORDER BY s.updated_at DESC, s.id DESC
         LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    queryOne<{ n: number }>(`SELECT COUNT(*) AS n FROM shows s ${w}`, params),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      kind: r.kind,
      language: r.language,
      status: r.status,
      isFree: !!r.is_free,
      isNew: !!r.is_new,
      coverMediaId: r.cover_media_id,
      coverUrl: r.cover_media_id ? mediaUrl(r.cover_media_id) : null,
      episodeCount: Number(r.ep_count ?? 0),
      publishedEpisodes: Number(r.ep_pub ?? 0),
      updatedAt: iso(r.updated_at),
    })),
    total: Number(totalRow?.n ?? 0),
  };
}

export async function getAdminShow(id: number): Promise<AdminShowDetail | null> {
  const showId = toId(id, "Show");
  const r = await queryOne<ShowRow>(
    `SELECT id, slug, title, description, kind, language, status, is_free, is_new, cover_media_id, created_at, updated_at,
            hero_focus_x, hero_focus_y, hero_fit, hero_zoom
       FROM shows WHERE id = ?`,
    [showId],
  );
  if (!r) return null;
  const g = await query<{ name: string }>(
    `SELECT g.name FROM show_genres sg JOIN genres g ON g.id = sg.genre_id
      WHERE sg.show_id = ? ORDER BY g.sort_order, g.name`,
    [showId],
  );
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description ?? "",
    kind: r.kind,
    language: r.language,
    status: r.status,
    isFree: !!r.is_free,
    isNew: !!r.is_new,
    coverMediaId: r.cover_media_id,
    coverUrl: r.cover_media_id ? mediaUrl(r.cover_media_id) : null,
    genres: g.map((x) => x.name),
    createdAt: iso(r.created_at),
    heroFocusX: r.hero_focus_x == null ? 75 : Number(r.hero_focus_x),
    heroFocusY: r.hero_focus_y == null ? 40 : Number(r.hero_focus_y),
    heroFit: r.hero_fit === "cover" ? "cover" : "contain",
    heroZoom: r.hero_zoom == null ? 100 : Number(r.hero_zoom),
  };
}

export async function getShowSlug(showId: number): Promise<string | null> {
  const r = await queryOne<{ slug: string }>("SELECT slug FROM shows WHERE id = ?", [toId(showId, "Show")]);
  return r?.slug ?? null;
}

export interface ShowInput {
  title: string;
  slug?: string;
  description?: string;
  kind: string;
  language: string;
  isFree: boolean;
  isNew?: boolean;
  status?: PublishStatus;
  heroFocusX?: number;
  heroFocusY?: number;
  heroFit?: "contain" | "cover";
  heroZoom?: number;
}

function validKind(v: unknown): ShowKindValue {
  const k = SHOW_KINDS.find((x) => x.value === v);
  if (!k) throw new AdminError("Pick what kind of show this is.");
  return k.value;
}
function validLanguage(v: unknown): string {
  const l = (ADMIN_LANGUAGES as readonly string[]).find((x) => x === v);
  if (!l) throw new AdminError("Pick a language from the list.");
  return l;
}

function hueFor(title: string): number {
  let h = 0;
  for (const ch of title) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return h % 360;
}

async function slugTaken(slug: string, exceptShowId?: number): Promise<boolean> {
  const r = await queryOne<{ id: number }>("SELECT id FROM shows WHERE slug = ? AND id <> ? LIMIT 1", [
    slug,
    exceptShowId ?? 0,
  ]);
  return !!r;
}

async function uniqueShowSlug(base: string, exceptShowId?: number): Promise<string> {
  const b = base || "show";
  for (let i = 1; i <= 60; i++) {
    const cand = i === 1 ? b : `${b.slice(0, 150)}-${i}`;
    if (!(await slugTaken(cand, exceptShowId))) return cand;
  }
  return `${b.slice(0, 140)}-${Date.now().toString(36)}`;
}

export async function createShow(input: ShowInput): Promise<{ id: number; slug: string }> {
  const title = cleanLine(input.title, "Title", LIMITS.title);
  const description = cleanText(input.description, "Description", LIMITS.description);
  const kind = validKind(input.kind);
  const language = validLanguage(input.language);
  const status = input.status ? toStatus(input.status) : "draft";
  let slug = typeof input.slug === "string" ? input.slug.trim() : "";
  if (slug) {
    if (slug.length > LIMITS.slug || !SLUG_RE.test(slug)) {
      throw new AdminError("The web address can only use lowercase letters, numbers and dashes.");
    }
    if (await slugTaken(slug)) throw new AdminError("Another show already uses that web address. Change it a little.");
  } else {
    slug = await uniqueShowSlug(toSlug(title, 120));
  }
  try {
    const res = await exec(
      `INSERT INTO shows (slug, title, description, kind, language, is_free, is_new, hue, status,
                          hero_focus_x, hero_focus_y, hero_fit, hero_zoom)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        slug, title, description, kind, language, toBool(input.isFree), toBool(input.isNew), hueFor(title), status,
        clampInt(input.heroFocusX, 0, 100, 75), clampInt(input.heroFocusY, 0, 100, 40),
        input.heroFit === "cover" ? "cover" : "contain", clampInt(input.heroZoom, 50, 100, 100),
      ],
    );
    return { id: res.insertId, slug };
  } catch (e) {
    if (isDup(e)) throw new AdminError("Another show already uses that web address. Change it a little.");
    throw e;
  }
}

export async function updateShow(
  id: number,
  input: Partial<ShowInput>,
): Promise<{ slug: string; oldSlug: string }> {
  const showId = toId(id, "Show");
  const cur = await queryOne<{ slug: string }>("SELECT slug FROM shows WHERE id = ?", [showId]);
  if (!cur) throw new AdminError("That show no longer exists.");
  const sets: string[] = [];
  const vals: unknown[] = [];
  let slug = cur.slug;
  if (input.title !== undefined) {
    sets.push("title = ?");
    vals.push(cleanLine(input.title, "Title", LIMITS.title));
  }
  if (input.description !== undefined) {
    sets.push("description = ?");
    vals.push(cleanText(input.description, "Description", LIMITS.description));
  }
  if (input.kind !== undefined) {
    sets.push("kind = ?");
    vals.push(validKind(input.kind));
  }
  if (input.language !== undefined) {
    sets.push("language = ?");
    vals.push(validLanguage(input.language));
  }
  if (input.isFree !== undefined) {
    sets.push("is_free = ?");
    vals.push(toBool(input.isFree));
  }
  if (input.isNew !== undefined) {
    sets.push("is_new = ?");
    vals.push(toBool(input.isNew));
  }
  if (input.status !== undefined) {
    sets.push("status = ?");
    vals.push(toStatus(input.status));
  }
  if (input.heroFocusX !== undefined) {
    sets.push("hero_focus_x = ?");
    vals.push(clampInt(input.heroFocusX, 0, 100, 50));
  }
  if (input.heroFocusY !== undefined) {
    sets.push("hero_focus_y = ?");
    vals.push(clampInt(input.heroFocusY, 0, 100, 40));
  }
  if (input.heroFit !== undefined) {
    sets.push("hero_fit = ?");
    vals.push(input.heroFit === "cover" ? "cover" : "contain");
  }
  if (input.heroZoom !== undefined) {
    sets.push("hero_zoom = ?");
    vals.push(clampInt(input.heroZoom, 50, 100, 100));
  }
  if (input.slug !== undefined) {
    const s = String(input.slug).trim();
    if (!s || s.length > LIMITS.slug || !SLUG_RE.test(s)) {
      throw new AdminError("The web address can only use lowercase letters, numbers and dashes.");
    }
    if (s !== cur.slug) {
      if (await slugTaken(s, showId)) throw new AdminError("Another show already uses that web address.");
      sets.push("slug = ?");
      vals.push(s);
      slug = s;
    }
  }
  if (sets.length) {
    try {
      await exec(`UPDATE shows SET ${sets.join(", ")} WHERE id = ?`, [...vals, showId]);
    } catch (e) {
      if (isDup(e)) throw new AdminError("Another show already uses that web address.");
      throw e;
    }
  }
  return { slug, oldSlug: cur.slug };
}

export async function clearShowCover(showId: number): Promise<void> {
  await exec("UPDATE shows SET cover_media_id = NULL WHERE id = ?", [toId(showId, "Show")]);
}

export async function deleteShow(id: number): Promise<{ slug: string; title: string }> {
  const showId = toId(id, "Show");
  const cur = await queryOne<{ slug: string; title: string }>("SELECT slug, title FROM shows WHERE id = ?", [showId]);
  if (!cur) throw new AdminError("That show no longer exists.");
  await exec("DELETE FROM shows WHERE id = ?", [showId]); // episodes and genre links cascade; media files stay in the library
  return cur;
}

/* ------------------------------------------------------------------ genres */

async function uniqueGenreSlug(c: PoolConnection, base: string, exceptId?: number): Promise<string> {
  const b = base || "genre";
  for (let i = 1; i <= 60; i++) {
    const cand = i === 1 ? b : `${b.slice(0, 70)}-${i}`;
    const [rows] = await c.query<RowDataPacket[]>("SELECT id FROM genres WHERE slug = ? AND id <> ? LIMIT 1", [
      cand,
      exceptId ?? 0,
    ]);
    if (!rows.length) return cand;
  }
  return `${b.slice(0, 60)}-${Date.now().toString(36)}`;
}

async function findOrCreateGenre(c: PoolConnection, name: string): Promise<number> {
  const [rows] = await c.query<RowDataPacket[]>("SELECT id FROM genres WHERE name = ? LIMIT 1", [name]);
  if (rows[0]) return Number(rows[0].id);
  const slug = await uniqueGenreSlug(c, toSlug(name, 70));
  const [mx] = await c.query<RowDataPacket[]>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM genres");
  const [res] = await c.execute("INSERT INTO genres (name, slug, sort_order) VALUES (?, ?, ?)", [
    name,
    slug,
    Number(mx[0]?.n ?? 1),
  ]);
  return (res as { insertId: number }).insertId;
}

export async function setShowGenres(showId: number, genreNames: string[]): Promise<void> {
  const id = toId(showId, "Show");
  if (!Array.isArray(genreNames)) throw new AdminError("Genres are not valid.");
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of genreNames) {
    const n = cleanLine(raw, "Genre", LIMITS.genre);
    const key = n.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(n);
    }
  }
  if (names.length > LIMITS.maxGenresPerShow) {
    throw new AdminError(`Pick at most ${LIMITS.maxGenresPerShow} genres.`);
  }
  await tx(async (c) => {
    const ids: number[] = [];
    for (const n of names) ids.push(await findOrCreateGenre(c, n));
    await c.execute("DELETE FROM show_genres WHERE show_id = ?", [id]);
    if (ids.length) {
      await c.query("INSERT INTO show_genres (show_id, genre_id) VALUES ?", [ids.map((g) => [id, g])]);
    }
  });
}

export async function listAdminGenres(): Promise<AdminGenre[]> {
  const rows = await query<{ id: number; name: string; slug: string; n: number; cover: number | null }>(
    `SELECT g.id, g.name, g.slug, COUNT(sg.show_id) AS n, MAX(m.id) AS cover
       FROM genres g
       LEFT JOIN show_genres sg ON sg.genre_id = g.id
       LEFT JOIN media_files m ON m.id = g.cover_media_id AND m.status = 'ready'
      GROUP BY g.id, g.name, g.slug, g.sort_order
      ORDER BY g.sort_order, g.name`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    count: Number(r.n),
    coverMediaId: r.cover == null ? null : Number(r.cover),
    coverUrl: r.cover == null ? null : `/api/media/${Number(r.cover)}`,
  }));
}

/** Set (image media id) or clear (null) a genre's cover. */
export async function setGenreCover(genreId: number, mediaId: number | null): Promise<{ name: string }> {
  const gid = toId(genreId, "Genre");
  const g = await queryOne<{ name: string }>("SELECT name FROM genres WHERE id = ?", [gid]);
  if (!g) throw new AdminError("That genre no longer exists.");
  if (mediaId != null) {
    const mid = toId(mediaId, "Image");
    const m = await queryOne<{ kind: string }>("SELECT kind FROM media_files WHERE id = ? AND status = 'ready'", [mid]);
    if (!m) throw new AdminError("That image is no longer available.");
    if (m.kind !== "image") throw new AdminError("A genre cover has to be an image (JPG, PNG or WebP).");
    await exec("UPDATE genres SET cover_media_id = ? WHERE id = ?", [mid, gid]);
  } else {
    await exec("UPDATE genres SET cover_media_id = NULL WHERE id = ?", [gid]);
  }
  return { name: g.name };
}

export async function createGenre(name: string): Promise<AdminGenre> {
  const n = cleanLine(name, "Genre name", LIMITS.genre);
  return tx(async (c) => {
    const [dup] = await c.query<RowDataPacket[]>("SELECT id FROM genres WHERE name = ? LIMIT 1", [n]);
    if (dup.length) throw new AdminError("That genre already exists.");
    const id = await findOrCreateGenre(c, n);
    const [r] = await c.query<RowDataPacket[]>("SELECT id, name, slug FROM genres WHERE id = ?", [id]);
    return { id, name: String(r[0].name), slug: String(r[0].slug), count: 0, coverMediaId: null, coverUrl: null };
  });
}

export async function renameGenre(id: number, name: string): Promise<AdminGenre> {
  const gid = toId(id, "Genre");
  const n = cleanLine(name, "Genre name", LIMITS.genre);
  try {
    return await tx(async (c) => {
      const [cur] = await c.query<RowDataPacket[]>("SELECT id FROM genres WHERE id = ? FOR UPDATE", [gid]);
      if (!cur.length) throw new AdminError("That genre no longer exists.");
      const [dup] = await c.query<RowDataPacket[]>("SELECT id FROM genres WHERE name = ? AND id <> ? LIMIT 1", [n, gid]);
      if (dup.length) throw new AdminError("A genre with that name already exists.");
      const slug = await uniqueGenreSlug(c, toSlug(n, 70), gid);
      await c.execute("UPDATE genres SET name = ?, slug = ? WHERE id = ?", [n, slug, gid]);
      const [cnt] = await c.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM show_genres WHERE genre_id = ?", [gid]);
      const [cov] = await c.query<RowDataPacket[]>("SELECT cover_media_id FROM genres WHERE id = ?", [gid]);
      const cid = cov[0]?.cover_media_id == null ? null : Number(cov[0].cover_media_id);
      return { id: gid, name: n, slug, count: Number(cnt[0]?.n ?? 0), coverMediaId: cid, coverUrl: cid ? `/api/media/${cid}` : null };
    });
  } catch (e) {
    if (isDup(e)) throw new AdminError("A genre with that name already exists.");
    throw e;
  }
}

/** Returns the slugs of shows that used the genre, so their cache can be refreshed. */
export async function deleteGenre(id: number): Promise<{ name: string; showSlugs: string[] }> {
  const gid = toId(id, "Genre");
  const g = await queryOne<{ name: string }>("SELECT name FROM genres WHERE id = ?", [gid]);
  if (!g) throw new AdminError("That genre no longer exists.");
  const shows = await query<{ slug: string }>(
    "SELECT s.slug FROM show_genres sg JOIN shows s ON s.id = sg.show_id WHERE sg.genre_id = ?",
    [gid],
  );
  await exec("DELETE FROM genres WHERE id = ?", [gid]); // show_genres rows cascade
  return { name: g.name, showSlugs: shows.map((s) => s.slug) };
}

/* ------------------------------------------------------------------ site images (page banners) */

/** slot -> { mediaId, url } for every slot that has an uploaded image. */
export async function listAdminSiteImages(): Promise<Record<string, { mediaId: number; url: string }>> {
  const rows = await query<{ slot: string; media_id: number }>(
    `SELECT si.slot, m.id AS media_id FROM site_images si
       JOIN media_files m ON m.id = si.media_id AND m.status = 'ready'
      WHERE si.media_id IS NOT NULL`,
  );
  const out: Record<string, { mediaId: number; url: string }> = {};
  for (const r of rows) out[r.slot] = { mediaId: Number(r.media_id), url: `/api/media/${Number(r.media_id)}` };
  return out;
}

/** Set (image media id) or clear (null) the image of one fixed slot. */
export async function setSiteImage(slot: string, mediaId: number | null): Promise<void> {
  if (!isSiteImageSlot(slot)) throw new AdminError("That image spot does not exist.");
  if (mediaId == null) {
    await exec("DELETE FROM site_images WHERE slot = ?", [slot]);
    return;
  }
  const mid = toId(mediaId, "Image");
  const m = await queryOne<{ kind: string }>("SELECT kind FROM media_files WHERE id = ? AND status = 'ready'", [mid]);
  if (!m) throw new AdminError("That image is no longer available.");
  if (m.kind !== "image") throw new AdminError("A banner has to be an image (JPG, PNG or WebP).");
  await exec(
    "INSERT INTO site_images (slot, media_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE media_id = VALUES(media_id)",
    [slot, mid],
  );
}

/* ------------------------------------------------------------------ episodes */

interface EpisodeRow {
  id: number;
  show_id: number;
  number: number;
  title: string;
  duration_sec: number;
  is_free: number;
  status: PublishStatus;
  media_id: number | null;
  m_kind: "audio" | "video" | "image" | null;
  m_name: string | null;
  m_size: number | string | null;
  m_duration: number | null;
  // video pipeline columns (migration 003); absent from the legacy select
  audio_media_id?: number | null;
  m_proc?: ProcessingStatus | null;
  m_proc_err?: string | null;
  video_fit?: string | null;
}

const PROC_VALUES: readonly ProcessingStatus[] = ["none", "queued", "processing", "ready", "failed"];
function toProcessing(v: unknown): ProcessingStatus {
  return PROC_VALUES.includes(v as ProcessingStatus) ? (v as ProcessingStatus) : "none";
}

/** True for "Unknown column" / "Unknown table" errors, i.e. migration 003 has not run yet. */
function isMissingColumn(e: unknown): boolean {
  const code = (e as { code?: string })?.code;
  return code === "ER_BAD_FIELD_ERROR" || code === "ER_NO_SUCH_TABLE";
}

/** Remember for a minute that the pipeline columns are missing, so we do not pay a failing query each time. */
let pipelineMissingUntil = 0;
function pipelineColumnsExpected(): boolean {
  return Date.now() >= pipelineMissingUntil;
}
function notePipelineMissing(): void {
  pipelineMissingUntil = Date.now() + 60_000;
}

function episodeRowToDTO(r: EpisodeRow): AdminEpisode {
  return {
    id: r.id,
    showId: r.show_id,
    number: r.number,
    title: r.title,
    durationSec: Number(r.duration_sec) || 0,
    isFree: !!r.is_free,
    status: r.status,
    mediaId: r.m_kind ? r.media_id : null,
    mediaKind: r.m_kind,
    mediaName: r.m_name,
    mediaSize: r.m_size == null ? null : Number(r.m_size),
    mediaDurationSec: r.m_duration == null ? null : Number(r.m_duration),
    audioMediaId: r.audio_media_id == null ? null : Number(r.audio_media_id),
    processing: r.m_kind === "video" ? toProcessing(r.m_proc) : "none",
    processingError: r.m_kind === "video" && r.m_proc_err ? String(r.m_proc_err) : null,
    videoFit: r.video_fit === "fill" ? "fill" : "fit",
  };
}

function episodeSelect(withPipeline: boolean, withShow = false): string {
  return `SELECT e.id, e.show_id, e.number, e.title, e.duration_sec, e.is_free, e.status, e.media_id,
       m.kind AS m_kind, m.stored_name AS m_name, m.size_bytes AS m_size, m.duration_sec AS m_duration${
         withPipeline ? ", e.audio_media_id AS audio_media_id, m.processing_status AS m_proc, m.processing_error AS m_proc_err, e.video_fit AS video_fit" : ""
       }${withShow ? ", s.slug AS show_slug" : ""}
  FROM episodes e${withShow ? " JOIN shows s ON s.id = e.show_id" : ""}
  LEFT JOIN media_files m ON m.id = e.media_id AND m.status <> 'deleted'`;
}

/** Runs an episode query with the pipeline columns, falling back to the legacy columns until migration 003 exists. */
async function episodeRows<T extends EpisodeRow>(tail: string, params: unknown[], withShow = false): Promise<T[]> {
  if (pipelineColumnsExpected()) {
    try {
      return await query<T>(`${episodeSelect(true, withShow)} ${tail}`, params);
    } catch (e) {
      if (!isMissingColumn(e)) throw e;
      notePipelineMissing();
    }
  }
  return query<T>(`${episodeSelect(false, withShow)} ${tail}`, params);
}

export async function listAdminEpisodes(showId: number): Promise<AdminEpisode[]> {
  const rows = await episodeRows("WHERE e.show_id = ? ORDER BY e.number, e.id", [toId(showId, "Show")]);
  return rows.map(episodeRowToDTO);
}

export async function getAdminEpisode(id: number): Promise<(AdminEpisode & { showSlug: string }) | null> {
  const rows = await episodeRows<EpisodeRow & { show_slug: string }>("WHERE e.id = ?", [toId(id, "Episode")], true);
  const r = rows[0];
  return r ? { ...episodeRowToDTO(r), showSlug: r.show_slug } : null;
}

export interface EpisodeInput {
  id?: number;
  number?: number;
  title?: string;
  isFree?: boolean;
  status?: PublishStatus;
  durationSec?: number;
  videoFit?: "fit" | "fill";
}

/** Create (no id) or update (id) one episode. Media attachment goes through src/lib/db/media.ts. */
export async function upsertEpisode(showId: number, input: EpisodeInput): Promise<AdminEpisode> {
  const sid = toId(showId, "Show");
  if (input.id !== undefined) {
    const eid = toId(input.id, "Episode");
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (input.title !== undefined) {
      sets.push("title = ?");
      vals.push(cleanLine(input.title, "Episode title", LIMITS.episodeTitle));
    }
    if (input.isFree !== undefined) {
      sets.push("is_free = ?");
      vals.push(toBool(input.isFree));
    }
    if (input.status !== undefined) {
      sets.push("status = ?");
      vals.push(toStatus(input.status));
    }
    if (input.durationSec !== undefined) {
      sets.push("duration_sec = ?");
      vals.push(clampInt(input.durationSec, 0, 1_000_000, 0));
    }
    if (input.videoFit !== undefined) {
      if (input.videoFit !== "fit" && input.videoFit !== "fill") throw new AdminError("Pick Fit or Fill.");
      sets.push("video_fit = ?");
      vals.push(input.videoFit);
    }
    if (sets.length) {
      const res = await exec(`UPDATE episodes SET ${sets.join(", ")} WHERE id = ? AND show_id = ?`, [...vals, eid, sid]);
      if (!res.affectedRows) {
        const exists = await queryOne<{ id: number }>("SELECT id FROM episodes WHERE id = ? AND show_id = ?", [eid, sid]);
        if (!exists) throw new AdminError("That episode no longer exists.");
      }
    }
    const row = (await episodeRows("WHERE e.id = ? AND e.show_id = ?", [eid, sid]))[0];
    if (!row) throw new AdminError("That episode no longer exists.");
    return episodeRowToDTO(row);
  }

  // create
  const created = await tx(async (c) => {
    const [show] = await c.query<RowDataPacket[]>("SELECT id, is_free FROM shows WHERE id = ? FOR UPDATE", [sid]);
    if (!show.length) throw new AdminError("That show no longer exists.");
    const [mx] = await c.query<RowDataPacket[]>(
      "SELECT COALESCE(MAX(number), 0) AS m, COUNT(*) AS n FROM episodes WHERE show_id = ?",
      [sid],
    );
    if (Number(mx[0]?.n ?? 0) >= LIMITS.maxEpisodesPerShow) {
      throw new AdminError(`A show can have at most ${LIMITS.maxEpisodesPerShow} episodes.`);
    }
    let number = Number(mx[0]?.m ?? 0) + 1;
    if (input.number !== undefined) {
      const n = Number(input.number);
      if (!Number.isInteger(n) || n < 1 || n > 100000) throw new AdminError("Episode number must be 1 or more.");
      const [dup] = await c.query<RowDataPacket[]>("SELECT id FROM episodes WHERE show_id = ? AND number = ?", [sid, n]);
      if (dup.length) throw new AdminError(`Episode ${n} already exists.`);
      number = n;
    }
    const title = input.title !== undefined ? cleanLine(input.title, "Episode title", LIMITS.episodeTitle) : `Episode ${number}`;
    const free = input.isFree !== undefined ? toBool(input.isFree) : toBool(show[0].is_free);
    const status = input.status ? toStatus(input.status) : "published";
    const dur = input.durationSec !== undefined ? clampInt(input.durationSec, 0, 1_000_000, 0) : 0;
    const [res] = await c.execute(
      "INSERT INTO episodes (show_id, number, title, duration_sec, is_free, status) VALUES (?, ?, ?, ?, ?, ?)",
      [sid, number, title, dur, free, status],
    );
    return (res as { insertId: number }).insertId;
  });
  const row = (await episodeRows("WHERE e.id = ?", [created]))[0];
  if (!row) throw new AdminError("The episode could not be created.");
  return episodeRowToDTO(row);
}

export async function setEpisodeDuration(episodeId: number, sec: number | null | undefined): Promise<void> {
  if (sec == null) return;
  await exec("UPDATE episodes SET duration_sec = ? WHERE id = ?", [clampInt(sec, 0, 1_000_000, 0), toId(episodeId, "Episode")]);
}

/** Re-number a show's episodes to follow `orderedIds` (1..n) without tripping the unique key. */
async function renumber(c: PoolConnection, showId: number, orderedIds: number[]): Promise<void> {
  await c.execute("UPDATE episodes SET number = number + 1000000 WHERE show_id = ?", [showId]);
  for (let i = 0; i < orderedIds.length; i++) {
    await c.execute("UPDATE episodes SET number = ? WHERE id = ? AND show_id = ?", [i + 1, orderedIds[i], showId]);
  }
}

export async function deleteEpisode(id: number): Promise<{ showId: number; slug: string; title: string }> {
  const eid = toId(id, "Episode");
  return tx(async (c) => {
    const [rows] = await c.query<RowDataPacket[]>(
      "SELECT e.show_id, e.title, s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.id = ? FOR UPDATE",
      [eid],
    );
    if (!rows.length) throw new AdminError("That episode no longer exists.");
    const showId = Number(rows[0].show_id);
    await c.execute("DELETE FROM episodes WHERE id = ?", [eid]); // the media file stays in the library
    const [rest] = await c.query<RowDataPacket[]>("SELECT id FROM episodes WHERE show_id = ? ORDER BY number, id", [showId]);
    await renumber(c, showId, rest.map((r) => Number(r.id)));
    return { showId, slug: String(rows[0].slug), title: String(rows[0].title) };
  });
}

export async function reorderEpisodes(showId: number, orderedEpisodeIds: number[]): Promise<void> {
  const sid = toId(showId, "Show");
  if (!Array.isArray(orderedEpisodeIds) || orderedEpisodeIds.length > LIMITS.maxEpisodesPerShow) {
    throw new AdminError("The episode order is not valid.");
  }
  const ids = orderedEpisodeIds.map((x) => toId(x, "Episode"));
  if (new Set(ids).size !== ids.length) throw new AdminError("The episode order is not valid.");
  await tx(async (c) => {
    const [rows] = await c.query<RowDataPacket[]>("SELECT id FROM episodes WHERE show_id = ? FOR UPDATE", [sid]);
    const have = new Set(rows.map((r) => Number(r.id)));
    if (have.size !== ids.length || ids.some((x) => !have.has(x))) {
      throw new AdminError("The episode list changed in the meantime. Reload the page and try again.");
    }
    await renumber(c, sid, ids);
  });
}

/* ------------------------------------------------------------------ media helpers used by actions */

/** Slugs of every show that currently uses a media file (as cover or in an episode). */
export async function mediaUsageSlugs(mediaId: number): Promise<string[]> {
  const mid = toId(mediaId, "File");
  const rows = await query<{ slug: string }>(
    `SELECT s.slug FROM shows s WHERE s.cover_media_id = ?
     UNION
     SELECT s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.media_id = ?`,
    [mid, mid],
  );
  return rows.map((r) => r.slug);
}

/* ------------------------------------------------------------------ viewers */

export async function listViewers(
  opts: { q?: string; subscriber?: boolean; limit?: number; offset?: number } = {},
): Promise<{ items: AdminViewer[]; total: number }> {
  const limit = clampInt(opts.limit, 1, 100, 25);
  const offset = clampInt(opts.offset, 0, 1_000_000, 0);
  const where: string[] = [];
  const params: unknown[] = [];
  const q = (opts.q ?? "").trim().slice(0, LIMITS.search);
  if (q) {
    where.push("(name LIKE ? OR email LIKE ?)");
    const like = `%${escapeLike(q)}%`;
    params.push(like, like);
  }
  if (opts.subscriber !== undefined) {
    where.push(opts.subscriber ? IS_PREMIUM : `NOT ${IS_PREMIUM}`);
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, total] = await Promise.all([
    query<{
      id: number;
      name: string;
      email: string | null;
      avatar_url: string | null;
      is_subscriber: number;
      premium_until: Date | string | null;
      created_at: Date | string;
      last_login_at: Date | string | null;
    }>(
      `SELECT id, name, email, avatar_url, ${IS_PREMIUM} AS is_subscriber,
              IF(premium_until > UTC_TIMESTAMP(), premium_until, NULL) AS premium_until, created_at, last_login_at
         FROM users ${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    queryOne<{ n: number }>(`SELECT COUNT(*) AS n FROM users ${w}`, params),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      avatarUrl: r.avatar_url,
      isSubscriber: !!r.is_subscriber,
      premiumUntil: isoOrNull(r.premium_until),
      createdAt: iso(r.created_at),
      lastLoginAt: isoOrNull(r.last_login_at),
    })),
    total: Number(total?.n ?? 0),
  };
}

/** On gives access with no end date. Off ends all access, including time the viewer paid for (e.g. after a refund). */
export async function setSubscriber(userId: number, on: boolean): Promise<{ name: string }> {
  const uid = toId(userId, "Viewer");
  const u = await queryOne<{ name: string }>("SELECT name FROM users WHERE id = ?", [uid]);
  if (!u) throw new AdminError("That viewer no longer exists.");
  await exec(on ? "UPDATE users SET is_subscriber = 1 WHERE id = ?" : "UPDATE users SET is_subscriber = 0, premium_until = NULL WHERE id = ?", [uid]);
  return u;
}
