/**
 * One video processing job (server only). Owned by MEDIA2. See docs/VIDEO.md.
 *
 *   queued -> processing -> ready | failed
 *
 * 1. probe (duration, codecs) -> media_files.duration_sec
 * 2. faststart remux (stream copy, lossless) into STORAGE_DIR/.work, verified, then atomically
 *    swapped over the original (skipped when already faststart or not MP4/MOV)
 * 3. audio-only .m4a (AAC copied, otherwise 96 kb/s stereo AAC) placed next to the video as
 *    "<video-base>.m4a", inserted as kind 'audio' with derived_from_id, linked to every episode
 *    that uses the video via episodes.audio_media_id. A reprocess makes a NEW audio row (new id,
 *    so audio URLs stay immutable) and soft-deletes the old one.
 * Any error -> 'failed' + short reason; the original video always stays playable.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { exec, query, queryOne, tx } from "@/lib/db/pool";
import {
  StorageError,
  freeBytes,
  hashFile,
  placeFile,
  removeManagedFile,
  replaceFileAtomic,
  resolveInside,
  storageRoot,
  workPath,
} from "@/lib/storage";
import { formatBytes, splitExt } from "@/lib/filenames";
import { convertMkvToMp4, detectPictureArea, extractAudio, makePreviewClip, remuxFaststart, requireBinaries } from "./ffmpeg";
import { isFaststart, probeMedia, type ProbeResult } from "./probe";

const HEADROOM = 512 * 1024 * 1024;

class JobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JobError";
  }
}

interface VideoRow extends RowDataPacket {
  id: number;
  kind: string;
  original_name: string;
  stored_name: string;
  rel_path: string;
  mime: string;
  size_bytes: number | string;
  duration_sec: number | null;
  sha256: string | null;
  status: string;
  processing_status: string;
  uploaded_by: number | null;
}

/** Short, path-free reason for the admin UI (max 300 chars). */
function reason(e: unknown): string {
  let msg = e instanceof Error ? e.message : String(e);
  const code = (e as NodeJS.ErrnoException)?.code;
  if (code === "ENOSPC") msg = "The server ran out of disk space while processing";
  const root = storageRoot();
  msg = msg.split(root).join("<storage>").replace(/\s+/g, " ").trim();
  return (msg || "Processing failed").slice(0, 300);
}

function log(id: number, msg: string) {
  console.log(`[video] #${id} ${msg}`);
}

async function showSlugsFor(mediaId: number): Promise<string[]> {
  const rows = await query<RowDataPacket>(
    `SELECT DISTINCT s.slug FROM episodes e JOIN shows s ON s.id = e.show_id WHERE e.media_id = ? OR e.audio_media_id = ?`,
    [mediaId, mediaId],
  );
  return rows.map((r) => String(r.slug));
}

async function ensureSpace(needed: number, what: string) {
  const free = await freeBytes();
  if (free != null && free < needed) {
    throw new JobError(`Not enough free disk space to ${what}: needs ${formatBytes(needed)}, ${formatBytes(free)} free`);
  }
}

function sameish(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return true; // cannot compare: trust ffmpeg's exit code
  return Math.abs(a - b) <= Math.max(1.5, a * 0.01);
}

function containerFor(storedName: string, mime: string): "mp4" | "mov" | null {
  const ext = splitExt(storedName).ext;
  if (ext === "mov" || mime === "video/quicktime") return "mov";
  if (ext === "mp4" || ext === "m4v" || mime === "video/mp4") return "mp4";
  return null;
}

/** Throws unless the video row is still exactly the file we worked on. */
async function lockSameVideo(c: PoolConnection, id: number, relPath: string): Promise<void> {
  const [rows] = await c.query<RowDataPacket[]>("SELECT rel_path, status FROM media_files WHERE id = ? FOR UPDATE", [id]);
  const r = rows[0];
  if (!r || r.status !== "ready") throw new JobError("The video was deleted during processing");
  if (String(r.rel_path) !== relPath) throw new JobError("The video was renamed during processing. Reprocess it.");
}

// ---------------------------------------------------------------------------

async function stepRemux(row: VideoRow, abs: string, probe: ProbeResult): Promise<void> {
  const id = Number(row.id);
  const container = containerFor(row.stored_name, row.mime);
  const fast = container ? await isFaststart(abs) : null;
  const size = (await fs.stat(abs)).size;

  if (!container || fast !== false) {
    log(id, container ? "already faststart, remux skipped" : "not MP4/MOV, remux skipped");
    // Crash recovery: the file may have been swapped but the DB not updated.
    if (size !== Number(row.size_bytes) || !row.sha256) {
      const sha = await hashFile(abs);
      await exec("UPDATE media_files SET size_bytes = ?, sha256 = ? WHERE id = ? AND rel_path = ?", [size, sha, id, row.rel_path]);
    }
    return;
  }

  await ensureSpace(size + HEADROOM, "remux this video");
  const ext = splitExt(row.stored_name).ext || container;
  const out = await workPath(`${id}-${randomBytes(6).toString("hex")}.${ext}`);
  try {
    const t0 = Date.now();
    await remuxFaststart(abs, out, container);
    if ((await isFaststart(out)) !== true) throw new JobError("Remux output is not faststart");
    const after = await probeMedia(out);
    if (
      after.videoStreams !== probe.videoStreams ||
      after.audioStreams !== probe.audioStreams ||
      !sameish(probe.durationSec, after.durationSec)
    ) {
      throw new JobError("Remux output did not match the original (streams or duration differ)");
    }
    const newSize = (await fs.stat(out)).size;
    const sha = await hashFile(out);

    let swap: Awaited<ReturnType<typeof replaceFileAtomic>> | null = null;
    try {
      await tx(async (c) => {
        await lockSameVideo(c, id, row.rel_path);
        swap = await replaceFileAtomic(abs, out);
        await c.execute("UPDATE media_files SET size_bytes = ?, sha256 = ? WHERE id = ?", [newSize, sha, id]);
      });
    } catch (e) {
      const s = swap as Awaited<ReturnType<typeof replaceFileAtomic>> | null;
      if (s) await s.rollback();
      throw e;
    }
    await (swap as Awaited<ReturnType<typeof replaceFileAtomic>> | null)?.commit();
    log(id, `faststart remux done in ${Math.round((Date.now() - t0) / 1000)} s (${formatBytes(size)} -> ${formatBytes(newSize)})`);
  } finally {
    await fs.unlink(out).catch(() => {});
  }
}

const MP4_VIDEO_CODECS = new Set(["h264", "hevc", "av1", "vp9"]);
const MP4_COPY_AUDIO = new Set(["aac", "mp3"]);

function isMatroska(row: VideoRow): boolean {
  return splitExt(row.stored_name).ext === "mkv" || row.mime === "video/x-matroska";
}

/**
 * MKV -> MP4: video stream-copied, audio copied (AAC/MP3) or encoded to AAC, faststart. The row is
 * switched to the new "<base>.mp4" file in one transaction; the .mkv is deleted afterwards.
 * Mutates `row` so later steps see the new file.
 */
async function stepConvertMkv(row: VideoRow, abs: string, probe: ProbeResult): Promise<string> {
  const id = Number(row.id);
  if (!probe.video) throw new JobError("This MKV has no video stream");
  if (!MP4_VIDEO_CODECS.has(probe.video.codec)) {
    throw new JobError(
      `This MKV uses the "${probe.video.codec}" video codec, which browsers cannot play. Re-encode it to H.264 and upload it again.`,
    );
  }
  const size = (await fs.stat(abs)).size;
  await ensureSpace(size + HEADROOM, "convert this MKV to MP4");

  const out = await workPath(`${id}-${randomBytes(6).toString("hex")}.mp4`);
  let placedAbs: string | null = null;
  try {
    const t0 = Date.now();
    const copyAudio = !!probe.audio && MP4_COPY_AUDIO.has(probe.audio.codec);
    await convertMkvToMp4(abs, out, { hasAudio: !!probe.audio, copyAudio });
    if ((await isFaststart(out)) !== true) throw new JobError("Converted file is not faststart");
    const after = await probeMedia(out);
    if (after.videoStreams !== 1 || after.audioStreams !== (probe.audio ? 1 : 0) || !sameish(probe.durationSec, after.durationSec)) {
      throw new JobError("Converted MP4 did not match the original (streams or duration differ)");
    }
    const newSize = (await fs.stat(out)).size;
    const sha = await hashFile(out);

    const relNorm = row.rel_path.replace(/\\/g, "/");
    const dirRel = path.posix.dirname(relNorm);
    const base = splitExt(row.stored_name).base;
    const placed = await placeFile(out, dirRel === "." ? "" : dirRel, base, "mp4", async (rel) => {
      const r = await queryOne<RowDataPacket>("SELECT 1 AS x FROM media_files WHERE rel_path = ?", [rel]);
      return !!r;
    });
    placedAbs = placed.abs;

    await tx(async (c) => {
      await lockSameVideo(c, id, row.rel_path);
      await c.execute(
        "UPDATE media_files SET stored_name = ?, rel_path = ?, mime = 'video/mp4', size_bytes = ?, sha256 = ? WHERE id = ?",
        [placed.storedName, placed.relPath, newSize, sha, id],
      );
    });
    placedAbs = null; // owned by the DB row now
    const oldRel = row.rel_path;
    row.stored_name = placed.storedName;
    row.rel_path = placed.relPath;
    row.mime = "video/mp4";
    row.size_bytes = newSize;
    row.sha256 = sha;
    await removeManagedFile(oldRel).catch(() => {});
    log(
      id,
      `MKV converted to MP4 in ${Math.round((Date.now() - t0) / 1000)} s (${formatBytes(size)} -> ${formatBytes(newSize)}, audio ${copyAudio ? "copied" : probe.audio ? "encoded to AAC" : "none"})`,
    );
    return placed.abs;
  } finally {
    await fs.unlink(out).catch(() => {});
    if (placedAbs) await fs.unlink(placedAbs).catch(() => {});
  }
}

async function stepAudio(row: VideoRow, abs: string, probe: ProbeResult): Promise<number | null> {
  const id = Number(row.id);
  if (!probe.audio) {
    log(id, "no audio stream, audio-only track skipped");
    return null;
  }
  const copy = probe.audio.codec === "aac";
  const dur = probe.durationSec ?? 0;
  const estimate = copy ? (dur * (probe.audio.bitRate ?? 256_000)) / 8 : (dur * 96_000) / 8;
  await ensureSpace(Math.ceil(estimate * 1.2) + HEADROOM, "extract the audio track");

  const out = await workPath(`${id}-${randomBytes(6).toString("hex")}.m4a`);
  let placedAbs: string | null = null;
  try {
    const t0 = Date.now();
    const { copied } = await extractAudio(abs, out, copy);
    const ap = await probeMedia(out);
    if (ap.videoStreams !== 0 || ap.audioStreams !== 1) throw new JobError("Audio track output is invalid");
    const aSize = (await fs.stat(out)).size;
    const aSha = await hashFile(out);
    const aDur = ap.durationSec ?? probe.durationSec;

    // "<dir>/<video-base>.m4a", collision-safe.
    const relNorm = row.rel_path.replace(/\\/g, "/");
    const dirRel = path.posix.dirname(relNorm);
    const base = splitExt(row.stored_name).base;
    const placed = await placeFile(out, dirRel === "." ? "" : dirRel, base, "m4a", async (rel) => {
      const r = await queryOne<RowDataPacket>("SELECT 1 AS x FROM media_files WHERE rel_path = ?", [rel]);
      return !!r;
    });
    placedAbs = placed.abs;

    const oldRels: string[] = [];
    const audioId = await tx(async (c) => {
      await lockSameVideo(c, id, row.rel_path);
      const [old] = await c.query<RowDataPacket[]>(
        "SELECT id, rel_path, stored_name FROM media_files WHERE derived_from_id = ? AND kind = 'audio' AND status <> 'deleted' FOR UPDATE",
        [id],
      );
      const origName = `${splitExt(row.original_name).base || base}.m4a`.slice(0, 255);
      const [res] = await c.execute(
        `INSERT INTO media_files (kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, sha256,
                                  status, processing_status, derived_from_id, uploaded_by)
         VALUES ('audio', ?, ?, ?, 'audio/mp4', ?, ?, ?, 'ready', 'none', ?, ?)`,
        [origName, placed.storedName, placed.relPath, aSize, aDur == null ? null : Math.round(aDur), aSha, id, row.uploaded_by],
      );
      const newId = Number((res as { insertId: number }).insertId);
      const oldIds = old.map((o) => Number(o.id));
      await c.execute("UPDATE episodes SET audio_media_id = ? WHERE media_id = ?", [newId, id]);
      for (const o of old) {
        const oid = Number(o.id);
        await c.execute("UPDATE episodes SET audio_media_id = NULL WHERE audio_media_id = ?", [oid]);
        await c.execute("UPDATE episodes SET media_id = ? WHERE media_id = ?", [newId, oid]);
        await c.execute("UPDATE media_files SET status = 'deleted', rel_path = ? WHERE id = ?", [
          `.deleted/${oid}/${String(o.stored_name)}`.slice(0, 500),
          oid,
        ]);
        oldRels.push(String(o.rel_path));
      }
      if (oldIds.length) log(id, `replaced previous audio track(s) ${oldIds.join(", ")}`);
      return newId;
    });
    placedAbs = null; // owned by the DB row now
    for (const rel of oldRels) await removeManagedFile(rel).catch(() => {});
    log(
      id,
      `audio track #${audioId} ready (${copied ? "AAC copied" : "AAC 96k encoded"}, ${formatBytes(aSize)}) in ${Math.round((Date.now() - t0) / 1000)} s`,
    );
    return audioId;
  } finally {
    await fs.unlink(out).catch(() => {});
    if (placedAbs) await fs.unlink(placedAbs).catch(() => {});
  }
}

/** Size of the video and the real picture area inside it (black bars excluded), saved for the player. */
async function stepFraming(row: VideoRow, abs: string, probe: ProbeResult): Promise<void> {
  const id = Number(row.id);
  const w = probe.video?.width ?? null;
  const h = probe.video?.height ?? null;
  if (!probe.video || !w || !h) return;
  const t0 = Date.now();
  const area = (await detectPictureArea(abs, probe.durationSec, w, h)) ?? { x: 0, y: 0, w, h };
  await exec("UPDATE media_files SET video_w = ?, video_h = ?, crop_x = ?, crop_y = ?, crop_w = ?, crop_h = ? WHERE id = ?", [
    w, h, area.x, area.y, area.w, area.h, id,
  ]);
  log(id, `picture area ${area.w}x${area.h} at ${area.x},${area.y} in ${w}x${h} (${Math.round((Date.now() - t0) / 1000)} s)`);
}

const PREVIEW_SECONDS = 8;

/** An 8 s silent preview clip (stream copy) for the home carousel, stored as a derived 'video' row. */
async function stepPreview(row: VideoRow, abs: string, probe: ProbeResult): Promise<void> {
  const id = Number(row.id);
  const dur = probe.durationSec ?? 0;
  if (!probe.video || dur < 3) return;
  await ensureSpace(64 * 1024 * 1024, "make the preview clip");
  const start = dur > 20 ? Math.min(Math.max(dur * 0.08, 6), dur - PREVIEW_SECONDS - 1) : 0;
  const len = Math.min(PREVIEW_SECONDS, dur - start);

  const out = await workPath(`${id}-${randomBytes(6).toString("hex")}-preview.mp4`);
  let placedAbs: string | null = null;
  try {
    const t0 = Date.now();
    await makePreviewClip(abs, out, start, len);
    const pp = await probeMedia(out);
    if (pp.videoStreams !== 1) throw new JobError("Preview clip output is invalid");
    const size = (await fs.stat(out)).size;
    const sha = await hashFile(out);

    const relNorm = row.rel_path.replace(/\\/g, "/");
    const dirRel = path.posix.dirname(relNorm);
    const base = `${splitExt(row.stored_name).base}-preview`;
    const placed = await placeFile(out, dirRel === "." ? "" : dirRel, base, "mp4", async (rel) => {
      const r = await queryOne<RowDataPacket>("SELECT 1 AS x FROM media_files WHERE rel_path = ?", [rel]);
      return !!r;
    });
    placedAbs = placed.abs;

    // the clip is a stream copy, so it has the same size and picture area as the video it was cut from
    const src = await queryOne<RowDataPacket>("SELECT video_w, video_h, crop_x, crop_y, crop_w, crop_h FROM media_files WHERE id = ?", [id]);
    const oldRels: string[] = [];
    await tx(async (c) => {
      await lockSameVideo(c, id, row.rel_path);
      const [old] = await c.query<RowDataPacket[]>(
        "SELECT id, rel_path, stored_name FROM media_files WHERE derived_from_id = ? AND kind = 'video' AND status <> 'deleted' FOR UPDATE",
        [id],
      );
      await c.execute(
        `INSERT INTO media_files (kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, sha256,
                                  status, processing_status, derived_from_id, uploaded_by,
                                  video_w, video_h, crop_x, crop_y, crop_w, crop_h)
         VALUES ('video', ?, ?, ?, 'video/mp4', ?, ?, ?, 'ready', 'none', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `${base}.mp4`.slice(0, 255), placed.storedName, placed.relPath, size, Math.round(len), sha, id, row.uploaded_by,
          src?.video_w ?? null, src?.video_h ?? null, src?.crop_x ?? null, src?.crop_y ?? null, src?.crop_w ?? null, src?.crop_h ?? null,
        ],
      );
      for (const o of old) {
        const oid = Number(o.id);
        await c.execute("UPDATE media_files SET status = 'deleted', rel_path = ? WHERE id = ?", [
          `.deleted/${oid}/${String(o.stored_name)}`.slice(0, 500),
          oid,
        ]);
        oldRels.push(String(o.rel_path));
      }
    });
    placedAbs = null; // owned by the DB row now
    for (const rel of oldRels) await removeManagedFile(rel).catch(() => {});
    log(id, `preview clip ready (${formatBytes(size)}, ${Math.round(len)} s from ${Math.round(start)} s) in ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally {
    await fs.unlink(out).catch(() => {});
    if (placedAbs) await fs.unlink(placedAbs).catch(() => {});
  }
}

/**
 * Process one video. Returns the show slugs whose catalog cache should be revalidated.
 * Never throws for job failures (they are recorded as 'failed').
 */
export async function processMedia(mediaId: number): Promise<{ status: "ready" | "failed" | "skipped"; slugs: string[] }> {
  const id = Number(mediaId);
  // Claim: only one worker (in any process) may move a row from 'queued' to 'processing'.
  const claim = await exec(
    `UPDATE media_files SET processing_status = 'processing', processing_error = NULL
      WHERE id = ? AND kind = 'video' AND status = 'ready' AND processing_status = 'queued'`,
    [id],
  );
  if (claim.affectedRows === 0) return { status: "skipped", slugs: [] };

  const row = await queryOne<VideoRow>(
    `SELECT id, kind, original_name, stored_name, rel_path, mime, size_bytes, duration_sec, sha256, status,
            processing_status, uploaded_by
       FROM media_files WHERE id = ?`,
    [id],
  );
  const started = Date.now();
  try {
    if (!row) throw new JobError("Media row disappeared");
    log(id, `processing ${row.rel_path} (${formatBytes(Number(row.size_bytes))})`);
    let abs: string;
    try {
      abs = resolveInside(row.rel_path);
    } catch {
      throw new JobError("Invalid stored path");
    }
    const st = await fs.stat(abs).catch(() => null);
    if (!st || !st.isFile()) throw new JobError("The video file is missing on disk");

    await requireBinaries();
    let probe = await probeMedia(abs);
    if (!probe.video && !probe.audio) throw new JobError("No audio or video stream found in this file");
    if (isMatroska(row)) {
      abs = await stepConvertMkv(row, abs, probe);
      probe = await probeMedia(abs);
    }
    if (probe.durationSec) {
      await exec("UPDATE media_files SET duration_sec = ? WHERE id = ?", [Math.round(probe.durationSec), id]);
      await exec("UPDATE episodes SET duration_sec = ? WHERE media_id = ? AND duration_sec = 0", [Math.round(probe.durationSec), id]);
    }

    await stepRemux(row, abs, probe);
    await stepAudio(row, abs, probe);
    // Nice-to-have steps: a failure here never fails the video itself.
    for (const [name, step] of [["picture area", stepFraming], ["preview clip", stepPreview]] as const) {
      try {
        await step(row, abs, probe);
      } catch (e) {
        console.error(`[video] #${id} ${name} skipped: ${reason(e)}`);
      }
    }

    await exec(
      "UPDATE media_files SET processing_status = 'ready', processing_error = NULL WHERE id = ? AND processing_status = 'processing'",
      [id],
    );
    log(id, `ready in ${Math.round((Date.now() - started) / 1000)} s`);
    return { status: "ready", slugs: await showSlugsFor(id).catch(() => []) };
  } catch (e) {
    const msg = reason(e instanceof StorageError ? new Error(e.message) : e);
    console.error(`[video] #${id} failed: ${msg}`);
    await exec(
      "UPDATE media_files SET processing_status = 'failed', processing_error = ? WHERE id = ? AND processing_status = 'processing'",
      [msg, id],
    ).catch((err) => console.error("[video] could not record failure", err));
    return { status: "failed", slugs: await showSlugsFor(id).catch(() => []) };
  }
}
