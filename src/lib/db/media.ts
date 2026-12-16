/**
 * Media library data access (server only). Owned by the MEDIA agent.
 * Every mutation re-checks the admin session (defence in depth; callers also check).
 */
import fs from "node:fs/promises";
import path from "node:path";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { exec, query, queryOne, tx } from "./pool";
import type { MediaDTO, ProcessingStatus } from "./types";
import { requireAdmin } from "@/lib/auth/session";
import { revalidateCatalog } from "@/lib/db/cache";
import {
  StorageError,
  discardUpload,
  placeFile,
  removeManagedFile,
  resolveInside,
  type AssembledUpload,
} from "@/lib/storage";
import { episodeBaseName, isReservedName, parseEpisodeFilename, safeBaseName, slugify, splitExt } from "@/lib/filenames";
import { enqueueProcessing, isProcessing } from "@/lib/video/queue";

export { StorageError as MediaError };

interface MediaRow extends RowDataPacket {
  id: number;
  kind: MediaDTO["kind"];
  original_name: string;
  stored_name: string;
  rel_path: string;
  mime: string;
  size_bytes: number | string;
  duration_sec: number | null;
  sha256: string | null;
  status: MediaDTO["status"];
  processing_status: string | null;
  processing_error: string | null;
  derived_from_id: number | null;
  uploaded_by: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const COLS =
  "id, kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, sha256, status, processing_status, processing_error, derived_from_id, uploaded_by, created_at, updated_at";

const PROCESSING = new Set<ProcessingStatus>(["none", "queued", "processing", "ready", "failed"]);
function processingOf(v: unknown): ProcessingStatus {
  const s = String(v ?? "none") as ProcessingStatus;
  return PROCESSING.has(s) ? s : "none";
}

function iso(d: Date | string): string {
  const t = d instanceof Date ? d : new Date(d);
  return Number.isNaN(t.getTime()) ? String(d) : t.toISOString();
}

function toDTO(r: MediaRow): MediaDTO {
  return {
    id: Number(r.id),
    kind: r.kind,
    originalName: r.original_name,
    storedName: r.stored_name,
    relPath: r.rel_path,
    mime: r.mime,
    sizeBytes: Number(r.size_bytes),
    durationSec: r.duration_sec == null ? null : Number(r.duration_sec),
    status: r.status,
    createdAt: iso(r.created_at),
    processingStatus: processingOf(r.processing_status),
    processingError: r.processing_error ?? null,
    derivedFromId: r.derived_from_id == null ? null : Number(r.derived_from_id),
  };
}

export function mediaUrl(id: number): string {
  return `/api/media/${Number(id)}`;
}

function toId(v: unknown, what = "id"): number {
  const n = typeof v === "string" && /^\d{1,15}$/.test(v) ? Number(v) : v;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0) throw new StorageError(`Invalid ${what}`, 400, "bad_id");
  return n;
}

function safeRevalidate(slugs: Iterable<string>) {
  try {
    const set = new Set(slugs);
    if (set.size === 0) revalidateCatalog();
    for (const s of set) revalidateCatalog(s);
  } catch (e) {
    console.error("[media] revalidateCatalog failed", e);
  }
}

/** Direct audit insert (does not depend on the admin module). Never throws. */
export async function writeMediaAudit(adminId: number, action: string, target: string, meta?: unknown): Promise<void> {
  try {
    await exec("INSERT INTO audit_log (actor_type, actor_id, action, target, meta) VALUES ('admin', ?, ?, ?, ?)", [
      adminId,
      action.slice(0, 60),
      target.slice(0, 120),
      meta === undefined ? null : JSON.stringify(meta).slice(0, 4000),
    ]);
  } catch (e) {
    console.error("[media] audit insert failed", e);
  }
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

async function attachUsage(items: MediaDTO[]): Promise<MediaDTO[]> {
  if (items.length === 0) return items;
  const ids = items.map((m) => m.id);
  const videoIds = items.filter((m) => m.kind === "video").map((m) => m.id);
  const [eps, covers, derived] = await Promise.all([
    query<RowDataPacket>(
      `SELECT e.media_id, e.number, s.id AS show_id, s.title
         FROM episodes e JOIN shows s ON s.id = e.show_id
        WHERE e.media_id IN (?) ORDER BY s.title, e.number`,
      [ids],
    ),
    query<RowDataPacket>("SELECT id, title, cover_media_id FROM shows WHERE cover_media_id IN (?) ORDER BY title", [ids]),
    videoIds.length
      ? query<RowDataPacket>(
          `SELECT derived_from_id, MAX(id) AS audio_id FROM media_files
            WHERE derived_from_id IN (?) AND kind = 'audio' AND status = 'ready' GROUP BY derived_from_id`,
          [videoIds],
        )
      : Promise.resolve([] as RowDataPacket[]),
  ]);
  const audioOf = new Map<number, number>(derived.map((r) => [Number(r.derived_from_id), Number(r.audio_id)]));
  const by = new Map<number, NonNullable<MediaDTO["usedBy"]>>();
  const push = (id: number, u: NonNullable<MediaDTO["usedBy"]>[number]) => {
    const list = by.get(id) ?? [];
    list.push(u);
    by.set(id, list);
  };
  for (const r of covers) push(Number(r.cover_media_id), { type: "cover", showId: Number(r.id), showTitle: String(r.title) });
  for (const r of eps)
    push(Number(r.media_id), {
      type: "episode",
      showId: Number(r.show_id),
      showTitle: String(r.title),
      episodeNumber: Number(r.number),
    });
  return items.map((m) => ({
    ...m,
    usedBy: by.get(m.id) ?? [],
    audioMediaId: m.kind === "video" ? (audioOf.get(m.id) ?? null) : m.kind === "audio" ? m.id : null,
  }));
}

export async function listMedia(opts: {
  q?: string;
  kind?: string;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: MediaDTO[]; total: number }> {
  const where = ["status <> 'deleted'"];
  const params: unknown[] = [];
  if (opts.kind === "audio" || opts.kind === "video" || opts.kind === "image") {
    where.push("kind = ?");
    params.push(opts.kind);
  }
  const q = typeof opts.q === "string" ? opts.q.trim().slice(0, 100) : "";
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push("(original_name LIKE ? OR stored_name LIKE ?)");
    params.push(like, like);
  }
  const limit = Math.min(200, Math.max(1, Math.floor(Number(opts.limit) || 50)));
  const offset = Math.max(0, Math.floor(Number(opts.offset) || 0));
  const w = where.join(" AND ");
  const [rows, count] = await Promise.all([
    query<MediaRow>(`SELECT ${COLS} FROM media_files WHERE ${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      offset,
    ]),
    queryOne<RowDataPacket>(`SELECT COUNT(*) AS n FROM media_files WHERE ${w}`, params),
  ]);
  return { items: await attachUsage(rows.map(toDTO)), total: Number(count?.n ?? 0) };
}

export async function getMedia(id: number): Promise<MediaDTO | null> {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  const row = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status <> 'deleted'`, [n]);
  if (!row) return null;
  return (await attachUsage([toDTO(row)]))[0];
}

export type MediaAccess = "public" | "subscriber" | "admin";

/** Everything the streaming route needs: the file row plus who may see it. */
export async function getMediaForServe(id: number): Promise<{
  id: number;
  kind: MediaDTO["kind"];
  mime: string;
  relPath: string;
  storedName: string;
  sizeBytes: number;
  sha256: string | null;
  access: MediaAccess;
  /** The file may still change (video not yet through the faststart remux): no long caching. */
  mayChange: boolean;
} | null> {
  const row = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status = 'ready'`, [id]);
  if (!row) return null;
  let access: MediaAccess = "admin";
  if (row.kind === "image") {
    const cover = await queryOne<RowDataPacket>(
      "SELECT 1 AS ok FROM shows WHERE cover_media_id = ? AND status = 'published' LIMIT 1",
      [id],
    );
    if (cover) access = "public";
    else {
      const genre = await queryOne<RowDataPacket>("SELECT 1 AS ok FROM genres WHERE cover_media_id = ? LIMIT 1", [id]);
      if (genre) access = "public";
      else {
        const banner = await queryOne<RowDataPacket>("SELECT 1 AS ok FROM site_images WHERE media_id = ? LIMIT 1", [id]);
        if (banner) access = "public";
      }
    }
  } else if (row.kind === "video" && row.derived_from_id != null) {
    // An 8 s silent preview clip of a published show's video: public, even when the episode is paid.
    const live = await queryOne<RowDataPacket>(
      `SELECT 1 AS ok FROM episodes e JOIN shows s ON s.id = e.show_id
        WHERE e.media_id = ? AND e.status = 'published' AND s.status = 'published' LIMIT 1`,
      [row.derived_from_id],
    );
    if (live) access = "public";
  } else {
    // A derived audio track follows the rules of every episode that references it via audio_media_id.
    const eps = await query<RowDataPacket>(
      `SELECT (e.is_free = 1 OR s.is_free = 1) AS free
         FROM episodes e JOIN shows s ON s.id = e.show_id
        WHERE (e.media_id = ? OR e.audio_media_id = ?) AND e.status = 'published' AND s.status = 'published'`,
      [id, id],
    );
    if (eps.some((r) => Number(r.free) === 1)) access = "public";
    else if (eps.length > 0) access = "subscriber";
  }
  return {
    id: Number(row.id),
    kind: row.kind,
    mime: row.mime,
    relPath: row.rel_path,
    storedName: row.stored_name,
    sizeBytes: Number(row.size_bytes),
    sha256: row.sha256,
    access,
    // Only a video's first faststart remux rewrites bytes in place; once 'ready' it is final.
    // (Derived audio gets a NEW id on every reprocess; uploaded audio and images never change.)
    mayChange: row.kind === "video" && processingOf(row.processing_status) !== "ready",
  };
}

// ---------------------------------------------------------------------------
// Upload completion
// ---------------------------------------------------------------------------

async function showForPath(showId: number): Promise<{ id: number; slug: string; dir: string }> {
  const s = await queryOne<RowDataPacket>("SELECT id, slug FROM shows WHERE id = ?", [showId]);
  if (!s) throw new StorageError("Show not found", 404, "no_show");
  let dir = slugify(String(s.slug), 120) || `show-${showId}`;
  if (isReservedName(dir)) dir = `show-${dir}`;
  return { id: Number(s.id), slug: String(s.slug), dir };
}

/**
 * Move a verified upload into its managed place and create the media_files row (status 'ready').
 * `as: "cover"` sets the show's cover; `as: "episode"` with a show and an episode number (given or
 * parsed from the file name) attaches it to that episode, creating a draft episode if none exists.
 */
export async function createMediaFromUpload(
  up: AssembledUpload,
  opts: { adminId: number; durationSec?: unknown; showId?: unknown; episodeNumber?: unknown; as?: unknown },
): Promise<MediaDTO> {
  const { meta } = up;
  const showId = opts.showId == null || opts.showId === "" ? null : toId(opts.showId, "show id");
  let as: "episode" | "cover" | null = opts.as === "cover" || opts.as === "episode" ? opts.as : null;
  if (!as && showId) as = meta.kind === "image" ? "cover" : "episode";
  if (as === "cover" && meta.kind !== "image") throw new StorageError("A cover must be an image", 400, "bad_kind");
  if (as === "episode" && meta.kind === "image") throw new StorageError("An episode must be audio or video", 400, "bad_kind");
  if (as && !showId) as = null;

  const dur = Number(opts.durationSec);
  const durationSec = Number.isFinite(dur) && dur > 0 && dur < 10_000_000 ? Math.round(dur) : null;

  const parsed = parseEpisodeFilename(meta.filename);
  let epNumber: number | null = null;
  if (as === "episode") {
    const given = Number(opts.episodeNumber);
    if (opts.episodeNumber != null && opts.episodeNumber !== "") {
      if (!Number.isSafeInteger(given) || given < 1 || given > 100000) throw new StorageError("Invalid episode number", 400, "bad_number");
      epNumber = given;
    } else if (parsed?.number && parsed.number > 0) {
      epNumber = parsed.number;
    }
  }

  const show = showId ? await showForPath(showId) : null;
  let dirRel: string;
  let base: string;
  if (as === "cover" && show) {
    dirRel = "covers";
    base = show.dir;
  } else if (show) {
    dirRel = show.dir;
    base = epNumber
      ? episodeBaseName(epNumber, parsed?.title ?? "")
      : safeBaseName(parsed?.title ?? meta.filename) || `${meta.kind}-${Date.now().toString(36)}`;
  } else {
    dirRel = "library";
    base = safeBaseName(meta.filename) || `${meta.kind}-${Date.now().toString(36)}`;
  }

  const placed = await placeFile(up.dataPath, dirRel, base, meta.ext, async (rel) => {
    const r = await queryOne<RowDataPacket>("SELECT 1 AS x FROM media_files WHERE rel_path = ?", [rel]);
    return !!r;
  });

  let mediaId: number;
  try {
    mediaId = await tx(async (c: PoolConnection) => {
      const [res] = await c.execute(
        `INSERT INTO media_files (kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, sha256, status, processing_status, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)`,
        [
          meta.kind,
          meta.filename,
          placed.storedName,
          placed.relPath,
          meta.mime,
          meta.size,
          durationSec,
          up.sha256,
          meta.kind === "video" ? "queued" : "none",
          opts.adminId,
        ],
      );
      const id = Number((res as { insertId: number }).insertId);
      if (as === "cover" && show) {
        await c.execute("UPDATE shows SET cover_media_id = ? WHERE id = ?", [id, show.id]);
      } else if (as === "episode" && show && epNumber) {
        const title = (parsed?.title || `Episode ${epNumber}`).slice(0, 200);
        // A new file means the old derived audio no longer matches: the pipeline sets it again.
        await c.execute(
          `INSERT INTO episodes (show_id, number, title, duration_sec, media_id, audio_media_id)
           VALUES (?, ?, ?, ?, ?, NULL)
           ON DUPLICATE KEY UPDATE media_id = VALUES(media_id), audio_media_id = NULL,
             duration_sec = IF(duration_sec = 0, VALUES(duration_sec), duration_sec)`,
          [show.id, epNumber, title, durationSec ?? 0, id],
        );
      }
      return id;
    });
  } catch (e) {
    // Put the file back so the client can retry "complete".
    await fs.rename(placed.abs, up.dataPath).catch((err) => console.error("[media] could not restore upload", err));
    throw e;
  }

  await discardUpload(meta.uploadId);
  if (meta.kind === "video") {
    // Background: probe, faststart remux, audio-only track. Never blocks this request.
    void enqueueProcessing(mediaId).catch((e) => console.error("[video] enqueue failed", e));
  }
  if (show) safeRevalidate([show.slug]);
  await writeMediaAudit(opts.adminId, "media.upload", `media:${mediaId}`, {
    name: meta.filename,
    relPath: placed.relPath,
    size: meta.size,
    as,
    showId,
    episodeNumber: epNumber,
  });
  const dto = await getMedia(mediaId);
  if (!dto) throw new StorageError("Upload saved but could not be read back", 500, "internal");
  return dto;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function showSlugsForMedia(c: PoolConnection, id: number): Promise<string[]> {
  const [rows] = await c.query<RowDataPacket[]>(
    `SELECT s.slug FROM shows s WHERE s.cover_media_id = ?
     UNION SELECT s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.media_id = ? OR e.audio_media_id = ?`,
    [id, id, id],
  );
  return rows.map((r) => String(r.slug));
}

/**
 * Rename the managed file: slugified, extension kept, "-2"/"-3" on collisions, fs.rename + UPDATE
 * in one transaction (the file is moved back if the DB step fails). Never leaves STORAGE_DIR.
 */
export async function renameMedia(id: number, newBaseName: string): Promise<MediaDTO> {
  await requireAdmin();
  const mediaId = toId(id);
  if (typeof newBaseName !== "string" || !newBaseName.trim()) throw new StorageError("Enter a new name", 400, "bad_name");
  if (newBaseName.length > 200) throw new StorageError("That name is too long", 400, "bad_name");
  if (/[\\/]|\.\./.test(newBaseName) || newBaseName.includes("\0")) {
    throw new StorageError("Names cannot contain slashes or '..'", 400, "bad_name");
  }
  const base = safeBaseName(newBaseName);
  if (!base) {
    throw new StorageError(
      isReservedName(slugify(newBaseName)) && slugify(newBaseName)
        ? "That name is reserved, pick another"
        : "Use at least one letter or number (a-z, 0-9)",
      400,
      "bad_name",
    );
  }

  const row = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status = 'ready'`, [mediaId]);
  if (!row) throw new StorageError("Media not found", 404, "not_found");
  const ext = splitExt(row.stored_name).ext || splitExt(row.rel_path).ext;
  if (!ext) throw new StorageError("Stored file has no extension", 500, "internal");
  const dirRel = path.posix.dirname(row.rel_path.replace(/\\/g, "/"));
  const dir = dirRel === "." ? "" : dirRel;
  const oldAbs = resolveInside(row.rel_path);
  if (`${base}.${ext}` === row.stored_name) return (await getMedia(mediaId))!;

  // Every file move done so far, undone in reverse order if anything fails.
  const moves: { from: string; to: string }[] = [];
  try {
    await tx(async (c) => {
      const [locked] = await c.query<RowDataPacket[]>(
        "SELECT rel_path, status FROM media_files WHERE id = ? FOR UPDATE",
        [mediaId],
      );
      if (!locked[0] || locked[0].status !== "ready" || locked[0].rel_path !== row.rel_path) {
        throw new StorageError("This file changed meanwhile, reload and try again", 409, "conflict");
      }
      const takenBy = (selfId: number) => async (rel: string) => {
        const [r] = await c.query<RowDataPacket[]>("SELECT 1 AS x FROM media_files WHERE rel_path = ? AND id <> ?", [rel, selfId]);
        return r.length > 0;
      };
      const placed = await placeFile(oldAbs, dir, base, ext, takenBy(mediaId), { selfRel: row.rel_path });
      if (placed.unchanged) return;
      moves.push({ from: oldAbs, to: placed.abs });
      // Paranoia: the destination must still be inside STORAGE_DIR.
      resolveInside(placed.relPath);
      await c.execute("UPDATE media_files SET stored_name = ?, rel_path = ? WHERE id = ?", [
        placed.storedName,
        placed.relPath,
        mediaId,
      ]);

      // A video's derived audio-only track keeps the same base name: "<base>.m4a".
      if (row.kind === "video") {
        const newBase = splitExt(placed.storedName).base;
        const [sibs] = await c.query<RowDataPacket[]>(
          "SELECT id, rel_path, stored_name FROM media_files WHERE derived_from_id = ? AND status = 'ready' FOR UPDATE",
          [mediaId],
        );
        for (const s of sibs) {
          const sid = Number(s.id);
          const sRel = String(s.rel_path);
          const sExt = splitExt(String(s.stored_name)).ext || "m4a";
          const sDirRel = path.posix.dirname(sRel.replace(/\\/g, "/"));
          const sAbs = resolveInside(sRel);
          const sp = await placeFile(sAbs, sDirRel === "." ? "" : sDirRel, newBase, sExt, takenBy(sid), { selfRel: sRel });
          if (sp.unchanged) continue;
          moves.push({ from: sAbs, to: sp.abs });
          resolveInside(sp.relPath);
          await c.execute("UPDATE media_files SET stored_name = ?, rel_path = ? WHERE id = ?", [sp.storedName, sp.relPath, sid]);
        }
      }
    });
  } catch (e) {
    for (const m of moves.reverse()) {
      await fs.rename(m.to, m.from).catch((err) => console.error("[media] rename rollback failed", err));
    }
    if ((e as { code?: string })?.code === "ER_DUP_ENTRY") throw new StorageError("That name is already taken", 409, "taken");
    throw e;
  }
  return (await getMedia(mediaId))!;
}

export async function attachMediaToEpisode(episodeId: number, mediaId: number): Promise<void> {
  await requireAdmin();
  const eid = toId(episodeId, "episode id");
  const mid = toId(mediaId, "media id");
  const m = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status = 'ready'`, [mid]);
  if (!m) throw new StorageError("Media not found", 404, "not_found");
  if (m.kind === "image") throw new StorageError("An episode needs an audio or video file", 400, "bad_kind");
  // A video brings its already-extracted audio track along (if the pipeline made one).
  let audioId: number | null = null;
  if (m.kind === "video") {
    const a = await queryOne<RowDataPacket>(
      "SELECT MAX(id) AS id FROM media_files WHERE derived_from_id = ? AND kind = 'audio' AND status = 'ready'",
      [mid],
    );
    audioId = a?.id == null ? null : Number(a.id);
  }
  const res = await exec(
    "UPDATE episodes SET media_id = ?, audio_media_id = ?, duration_sec = IF(duration_sec = 0, ?, duration_sec) WHERE id = ?",
    [mid, audioId, m.duration_sec ?? 0, eid],
  );
  // A video that was never processed (e.g. uploaded before the pipeline) gets queued now.
  if (m.kind === "video" && audioId == null && processingOf(m.processing_status) === "none") {
    void enqueueProcessing(mid).catch((e) => console.error("[video] enqueue failed", e));
  }
  if (res.affectedRows === 0) throw new StorageError("Episode not found", 404, "not_found");
  const s = await queryOne<RowDataPacket>("SELECT s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.id = ?", [eid]);
  if (s) safeRevalidate([String(s.slug)]);
}

export async function detachMedia(episodeId: number): Promise<void> {
  await requireAdmin();
  const eid = toId(episodeId, "episode id");
  await exec("UPDATE episodes SET media_id = NULL, audio_media_id = NULL WHERE id = ?", [eid]);
  const s = await queryOne<RowDataPacket>("SELECT s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.id = ?", [eid]);
  if (s) safeRevalidate([String(s.slug)]);
}

/** Set (or clear with mediaId = null) a show's cover image. */
export async function setShowCover(showId: number, mediaId: number | null): Promise<void> {
  await requireAdmin();
  const sid = toId(showId, "show id");
  if (mediaId != null) {
    const mid = toId(mediaId, "media id");
    const m = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status = 'ready'`, [mid]);
    if (!m) throw new StorageError("Media not found", 404, "not_found");
    if (m.kind !== "image") throw new StorageError("A cover must be an image", 400, "bad_kind");
  }
  const res = await exec("UPDATE shows SET cover_media_id = ? WHERE id = ?", [mediaId == null ? null : Number(mediaId), sid]);
  if (res.affectedRows === 0) throw new StorageError("Show not found", 404, "not_found");
  const s = await queryOne<RowDataPacket>("SELECT slug FROM shows WHERE id = ?", [sid]);
  if (s) safeRevalidate([String(s.slug)]);
}

/** Soft-delete one row inside a transaction: detach it everywhere and free its rel_path slot. */
async function softDeleteRow(c: PoolConnection, id: number, storedName: string): Promise<void> {
  await c.execute("UPDATE episodes SET media_id = NULL WHERE media_id = ?", [id]);
  await c.execute("UPDATE episodes SET audio_media_id = NULL WHERE audio_media_id = ?", [id]);
  await c.execute("UPDATE shows SET cover_media_id = NULL WHERE cover_media_id = ?", [id]);
  await c.execute("UPDATE genres SET cover_media_id = NULL WHERE cover_media_id = ?", [id]);
  await c.execute("UPDATE site_images SET media_id = NULL WHERE media_id = ?", [id]);
  // Free the UNIQUE rel_path slot so the name can be reused.
  await c.execute("UPDATE media_files SET status = 'deleted', rel_path = ? WHERE id = ?", [
    `.deleted/${id}/${storedName}`.slice(0, 500),
    id,
  ]);
}

/**
 * Soft-delete the row (detaching it everywhere) and remove the file from disk. Deleting a video
 * also deletes its derived audio-only track(s) and clears episodes.audio_media_id.
 */
export async function deleteMedia(id: number): Promise<void> {
  await requireAdmin();
  const mediaId = toId(id);
  const oldRels: string[] = [];
  let slugs: string[] = [];
  await tx(async (c) => {
    const [rows] = await c.query<RowDataPacket[]>(
      "SELECT kind, rel_path, stored_name, status FROM media_files WHERE id = ? FOR UPDATE",
      [mediaId],
    );
    const r = rows[0];
    if (!r || r.status === "deleted") throw new StorageError("Media not found", 404, "not_found");
    oldRels.push(String(r.rel_path));
    slugs = await showSlugsForMedia(c, mediaId);
    const [derived] = await c.query<RowDataPacket[]>(
      "SELECT id, rel_path, stored_name FROM media_files WHERE derived_from_id = ? AND status <> 'deleted' FOR UPDATE",
      [mediaId],
    );
    for (const d of derived) {
      slugs.push(...(await showSlugsForMedia(c, Number(d.id))));
      oldRels.push(String(d.rel_path));
      await softDeleteRow(c, Number(d.id), String(d.stored_name));
    }
    await softDeleteRow(c, mediaId, String(r.stored_name));
  });
  for (const rel of oldRels) {
    try {
      await removeManagedFile(rel);
    } catch (e) {
      console.error("[media] file removal failed", e);
    }
  }
  if (slugs.length) safeRevalidate(slugs);
}

// ---------------------------------------------------------------------------
// Video pipeline: status + reprocess
// ---------------------------------------------------------------------------

export interface ProcessingItem {
  id: number;
  processingStatus: ProcessingStatus;
  processingError: string | null;
  audioMediaId: number | null;
  durationSec: number | null;
}

/** Status of up to 200 media ids (deleted / unknown ids are omitted). */
export async function getProcessingStatuses(ids: number[]): Promise<ProcessingItem[]> {
  const list = [...new Set(ids.filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, 200);
  if (list.length === 0) return [];
  const [rows, derived] = await Promise.all([
    query<RowDataPacket>(
      `SELECT id, kind, processing_status, processing_error, duration_sec FROM media_files
        WHERE id IN (?) AND status <> 'deleted'`,
      [list],
    ),
    query<RowDataPacket>(
      `SELECT derived_from_id, MAX(id) AS audio_id FROM media_files
        WHERE derived_from_id IN (?) AND kind = 'audio' AND status = 'ready' GROUP BY derived_from_id`,
      [list],
    ),
  ]);
  const audioOf = new Map<number, number>(derived.map((r) => [Number(r.derived_from_id), Number(r.audio_id)]));
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  const out: ProcessingItem[] = [];
  for (const id of list) {
    const r = byId.get(id);
    if (!r) continue;
    const kind = String(r.kind);
    let status = processingOf(r.processing_status);
    // The DB can briefly say 'queued' while this process is already working on it.
    if (kind === "video" && status === "queued" && isProcessing(id)) status = "processing";
    out.push({
      id,
      processingStatus: status,
      processingError: status === "failed" ? ((r.processing_error as string | null) ?? null) : null,
      audioMediaId: kind === "video" ? (audioOf.get(id) ?? null) : kind === "audio" ? id : null,
      durationSec: r.duration_sec == null ? null : Number(r.duration_sec),
    });
  }
  return out;
}

/** Queue a video for processing again (faststart check + fresh audio track). */
export async function reprocessMedia(id: number): Promise<ProcessingItem> {
  await requireAdmin();
  const mediaId = toId(id);
  const row = await queryOne<MediaRow>(`SELECT ${COLS} FROM media_files WHERE id = ? AND status = 'ready'`, [mediaId]);
  if (!row) throw new StorageError("Media not found", 404, "not_found");
  if (row.kind !== "video") throw new StorageError("Only videos are processed", 400, "bad_kind");
  if (processingOf(row.processing_status) === "processing" || isProcessing(mediaId)) {
    throw new StorageError("This video is being processed right now", 409, "busy");
  }
  const ok = await enqueueProcessing(mediaId, { force: true });
  if (!ok) throw new StorageError("Could not queue this video", 409, "busy");
  const [item] = await getProcessingStatuses([mediaId]);
  return item ?? { id: mediaId, processingStatus: "queued", processingError: null, audioMediaId: null, durationSec: null };
}
