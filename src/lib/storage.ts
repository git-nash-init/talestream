/**
 * Server-only file storage for TaleStream media. Owned by the MEDIA agent.
 *
 * Layout under STORAGE_DIR:
 *   <show-slug>/ep-<nn>-<slug>.<ext>     episode media
 *   covers/<show-slug>.<ext>             show covers
 *   library/<slug>.<ext>                 uploads not tied to a show yet
 *   .incoming/<uploadId>/                in-progress chunked uploads (data, meta.json, ok/<index>)
 *   .work/                               video pipeline temp files (remux output, audio, backups)
 *   <dir>/<video-base>.m4a               derived audio-only track next to its video
 *
 * Memory: every byte moves through Node streams with small (64 KiB) buffers. Nothing ever
 * holds a whole chunk or file in memory.
 */
import { createHash, randomBytes, type Hash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable, Transform, type TransformCallback } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { CHUNK_SIZE, MAX_BYTES, MIN_BYTES, ALLOWED_MIME, formatBytes, normalizeMime, type MediaKind } from "./filenames";

// ---------------------------------------------------------------------------
// Root + path safety
// ---------------------------------------------------------------------------

export function storageRoot(): string {
  return path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), ".storage"));
}

export class StorageError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "bad_request",
  ) {
    super(message);
    this.name = "StorageError";
  }
}

/**
 * Resolve a storage-relative path to an absolute one, refusing anything that escapes the root.
 * `allowHidden` permits segments starting with "." (only our own .incoming/.deleted internals).
 */
export function resolveInside(rel: string, opts: { allowHidden?: boolean } = {}): string {
  if (typeof rel !== "string" || rel.length === 0 || rel.length > 500 || rel.includes("\0")) {
    throw new StorageError("Invalid path", 400, "bad_path");
  }
  const norm = rel.replace(/\\/g, "/");
  if (norm.startsWith("/") || /^[a-zA-Z]:/.test(norm) || path.isAbsolute(rel)) {
    throw new StorageError("Invalid path", 400, "bad_path");
  }
  const segs = norm.split("/");
  for (const s of segs) {
    if (s === "" || s === "." || s === "..") throw new StorageError("Invalid path", 400, "bad_path");
    if (!opts.allowHidden && s.startsWith(".")) throw new StorageError("Invalid path", 400, "bad_path");
  }
  const root = storageRoot();
  const abs = path.resolve(root, ...segs);
  if (!abs.startsWith(root + path.sep)) throw new StorageError("Invalid path", 400, "bad_path");
  return abs;
}

/**
 * Like resolveInside, but also follows symlinks and re-checks containment, so a planted symlink
 * cannot make us serve a file outside STORAGE_DIR. Returns null when the file does not exist.
 */
export async function resolveServable(rel: string): Promise<string | null> {
  const abs = resolveInside(rel);
  let real: string;
  let realRoot: string;
  try {
    [real, realRoot] = await Promise.all([fs.realpath(abs), fs.realpath(storageRoot())]);
  } catch {
    return null;
  }
  if (!real.startsWith(realRoot + path.sep)) return null;
  return real;
}

export async function ensureDir(abs: string): Promise<void> {
  await fs.mkdir(abs, { recursive: true });
}

async function exists(abs: string): Promise<boolean> {
  try {
    await fs.lstat(abs);
    return true;
  } catch {
    return false;
  }
}

/**
 * Move `srcAbs` to `destAbs` without ever clobbering an existing file: the destination is first
 * reserved with an exclusive create, then replaced by the rename. Throws StorageError(409) if taken.
 */
export async function moveNoClobber(srcAbs: string, destAbs: string): Promise<void> {
  await ensureDir(path.dirname(destAbs));
  let fh: fs.FileHandle;
  try {
    fh = await fs.open(destAbs, "wx");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new StorageError("Name already taken", 409, "taken");
    throw e;
  }
  await fh.close();
  try {
    await fs.rename(srcAbs, destAbs);
  } catch (e) {
    await fs.unlink(destAbs).catch(() => {});
    throw e;
  }
}

/**
 * Pick the first free `<dirRel>/<base>[-N].<ext>` (checked on disk and via `isTaken`, e.g. a DB lookup)
 * and move `srcAbs` there. Returns the new relative path and stored file name.
 */
export async function placeFile(
  srcAbs: string,
  dirRel: string,
  base: string,
  ext: string,
  isTaken: (rel: string) => Promise<boolean>,
  opts: { selfRel?: string } = {},
): Promise<{ relPath: string; storedName: string; abs: string; unchanged?: boolean }> {
  for (let i = 1; i <= 500; i++) {
    const storedName = `${i === 1 ? base : `${base}-${i}`}.${ext}`;
    const relPath = dirRel ? `${dirRel}/${storedName}` : storedName;
    const abs = resolveInside(relPath);
    // Renaming a file to the name it already has (e.g. "foo-2" -> "foo" while "foo" is taken).
    if (opts.selfRel && relPath === opts.selfRel) return { relPath, storedName, abs, unchanged: true };
    if (await exists(abs)) continue;
    if (await isTaken(relPath)) continue;
    try {
      await moveNoClobber(srcAbs, abs);
    } catch (e) {
      if (e instanceof StorageError && e.code === "taken") continue;
      throw e;
    }
    return { relPath, storedName, abs };
  }
  throw new StorageError("Could not find a free file name", 409, "taken");
}

/** Remove a managed file; missing files are fine. */
export async function removeManagedFile(rel: string): Promise<void> {
  let abs: string;
  try {
    abs = resolveInside(rel, { allowHidden: true });
  } catch {
    return;
  }
  await fs.unlink(abs).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT") throw e;
  });
  // tidy an empty parent folder (never the root)
  const dir = path.dirname(abs);
  if (dir !== storageRoot()) await fs.rmdir(dir).catch(() => {});
}

// ---------------------------------------------------------------------------
// Magic-byte sniffing
// ---------------------------------------------------------------------------

type Family = "mp3" | "isobmff" | "avif" | "wav" | "ogg" | "ebml" | "flac" | "jpeg" | "png" | "webp";

const FAMILY_OF_MIME: Record<string, Family[]> = {
  "audio/mpeg": ["mp3"],
  "audio/mp4": ["isobmff"],
  "audio/x-m4a": ["isobmff"],
  "audio/wav": ["wav"],
  "audio/ogg": ["ogg"],
  "audio/webm": ["ebml"],
  "audio/flac": ["flac"],
  "video/mp4": ["isobmff"],
  "video/webm": ["ebml"],
  "video/x-matroska": ["ebml"],
  "video/quicktime": ["isobmff"],
  "image/jpeg": ["jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/avif": ["avif"],
};

const IMAGE_BRANDS = new Set(["avif", "avis", "mif1", "msf1", "heic", "heix", "heim", "heis", "hevc", "hevx"]);

export function detectFamily(head: Uint8Array): Family | null {
  const b = head;
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 12 && ascii(0, 4) === "RIFF") {
    const t = ascii(8, 12);
    if (t === "WAVE") return "wav";
    if (t === "WEBP") return "webp";
    return null;
  }
  if (b.length >= 4 && ascii(0, 4) === "OggS") return "ogg";
  if (b.length >= 4 && ascii(0, 4) === "fLaC") return "flac";
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "ebml";
  if (b.length >= 12) {
    const box = ascii(4, 8);
    if (box === "ftyp") return IMAGE_BRANDS.has(ascii(8, 12)) ? "avif" : "isobmff";
    // Old QuickTime files may start with other atoms.
    if (box === "moov" || box === "mdat" || box === "wide" || box === "free" || box === "skip" || box === "pnot") return "isobmff";
  }
  if (b.length >= 3 && ascii(0, 3) === "ID3") {
    // ID3v2 tag precedes MP3 frames (and very rarely FLAC); accept as mp3 family.
    return "mp3";
  }
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0) return "mp3";
  return null;
}

/** True when the file header matches the declared (allow-listed) MIME type. */
export function sniffMatches(head: Uint8Array, mime: string): boolean {
  const m = normalizeMime(mime);
  if (!m) return false;
  const fam = detectFamily(head);
  if (!fam) return false;
  if (FAMILY_OF_MIME[m]?.includes(fam)) return true;
  // An ID3 tag in front of FLAC data.
  if (m === "audio/flac" && fam === "mp3" && String.fromCharCode(...head.subarray(0, 3)) === "ID3") return true;
  return false;
}

async function readHead(abs: string, n = 64): Promise<Buffer> {
  const fh = await fs.open(abs, "r");
  try {
    const buf = Buffer.alloc(n);
    const { bytesRead } = await fh.read(buf, 0, n, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

// ---------------------------------------------------------------------------
// Chunked resumable uploads
// ---------------------------------------------------------------------------

export const INCOMING = ".incoming";
const ABANDON_MS = 24 * 60 * 60 * 1000;
const FREE_SPACE_MARGIN = 256 * 1024 * 1024;

export interface UploadMeta {
  v: 1;
  uploadId: string;
  adminId: number;
  filename: string;
  size: number;
  mime: string;
  kind: MediaKind;
  ext: string;
  chunkSize: number;
  totalChunks: number;
  createdAt: number;
}

/** Process-local streaming sha256 for uploads whose chunks arrive in order (the normal case). */
interface HashState {
  hash: Hash;
  next: number;
  busy: boolean;
}
const g = globalThis as unknown as {
  __tsUploadHashes?: Map<string, HashState>;
  __tsChunkLocks?: Set<string>;
  __tsCompleting?: Set<string>;
  __tsLastCleanup?: number;
};
const hashes = (g.__tsUploadHashes ??= new Map());
const chunkLocks = (g.__tsChunkLocks ??= new Set());
const completing = (g.__tsCompleting ??= new Set());

const UPLOAD_ID_RE = /^[a-f0-9]{32}$/;

function uploadDir(uploadId: string): string {
  if (!UPLOAD_ID_RE.test(uploadId)) throw new StorageError("Unknown upload", 404, "no_upload");
  return resolveInside(`${INCOMING}/${uploadId}`, { allowHidden: true });
}

export async function readUploadMeta(uploadId: string, adminId: number): Promise<UploadMeta> {
  const dir = uploadDir(uploadId);
  let meta: UploadMeta;
  try {
    meta = JSON.parse(await fs.readFile(path.join(dir, "meta.json"), "utf8")) as UploadMeta;
  } catch {
    throw new StorageError("This upload has expired or was cancelled. Start it again.", 404, "no_upload");
  }
  if (meta.v !== 1 || meta.uploadId !== uploadId) throw new StorageError("Unknown upload", 404, "no_upload");
  if (meta.adminId !== adminId) throw new StorageError("This upload belongs to another admin", 403, "forbidden");
  return meta;
}

/** Remove .incoming sessions untouched for 24 h. Runs at most every 10 minutes. */
export async function cleanupAbandonedUploads(force = false): Promise<number> {
  const now = Date.now();
  if (!force && g.__tsLastCleanup && now - g.__tsLastCleanup < 10 * 60 * 1000) return 0;
  g.__tsLastCleanup = now;
  const base = resolveInside(INCOMING, { allowHidden: true });
  let entries: string[];
  try {
    entries = await fs.readdir(base);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of entries) {
    if (!UPLOAD_ID_RE.test(name)) continue;
    const dir = path.join(base, name);
    try {
      const stats = await Promise.all(
        ["", "meta.json", "data"].map((f) => fs.stat(path.join(dir, f)).catch(() => null)),
      );
      const newest = Math.max(0, ...stats.map((s) => (s ? s.mtimeMs : 0)));
      if (now - newest > ABANDON_MS && !completing.has(name)) {
        await fs.rm(dir, { recursive: true, force: true });
        hashes.delete(name);
        removed++;
      }
    } catch {
      /* ignore one bad entry */
    }
  }
  return removed;
}

export async function initUpload(input: {
  adminId: number;
  filename: unknown;
  size: unknown;
  mime: unknown;
}): Promise<UploadMeta> {
  const filename = typeof input.filename === "string" ? input.filename.trim().slice(0, 255) : "";
  if (!filename || filename.includes("\0")) throw new StorageError("Missing file name", 400, "bad_name");
  const mime = normalizeMime(typeof input.mime === "string" ? input.mime : "");
  if (!mime) throw new StorageError("This file type is not allowed", 415, "bad_type");
  const { kind, ext } = ALLOWED_MIME[mime];
  const size = Number(input.size);
  if (!Number.isSafeInteger(size) || size < MIN_BYTES) throw new StorageError("The file is empty or too small", 400, "bad_size");
  if (size > MAX_BYTES[kind]) {
    throw new StorageError(`Too large: ${kind} files can be at most ${formatBytes(MAX_BYTES[kind])}`, 413, "too_large");
  }

  await cleanupAbandonedUploads().catch(() => {});

  const root = storageRoot();
  await ensureDir(root);
  try {
    const st = await fs.statfs(root);
    const free = Number(st.bavail) * Number(st.bsize);
    if (Number.isFinite(free) && free < size + FREE_SPACE_MARGIN) {
      throw new StorageError("Not enough disk space on the server for this file", 507, "no_space");
    }
  } catch (e) {
    if (e instanceof StorageError) throw e;
  }

  const uploadId = randomBytes(16).toString("hex");
  const dir = uploadDir(uploadId);
  await ensureDir(path.join(dir, "ok"));
  const meta: UploadMeta = {
    v: 1,
    uploadId,
    adminId: input.adminId,
    filename,
    size,
    mime,
    kind,
    ext,
    chunkSize: CHUNK_SIZE,
    totalChunks: Math.ceil(size / CHUNK_SIZE),
    createdAt: Date.now(),
  };
  await fs.writeFile(path.join(dir, "meta.json"), JSON.stringify(meta), { flag: "wx" });
  await (await fs.open(path.join(dir, "data"), "wx")).close();
  hashes.set(uploadId, { hash: createHash("sha256"), next: 0, busy: false });
  return meta;
}

export function expectedChunkBytes(meta: UploadMeta, index: number): number {
  return Math.min(meta.chunkSize, meta.size - index * meta.chunkSize);
}

export async function receivedChunks(meta: UploadMeta): Promise<number[]> {
  const okDir = path.join(uploadDir(meta.uploadId), "ok");
  const names = await fs.readdir(okDir).catch(() => [] as string[]);
  return names
    .filter((n) => /^\d+$/.test(n))
    .map(Number)
    .filter((n) => n < meta.totalChunks)
    .sort((a, b) => a - b);
}

/** Counts bytes, enforces an exact upper bound, optionally feeds a hash. */
class ByteGate extends Transform {
  bytes = 0;
  constructor(
    private limit: number,
    private hash?: Hash,
  ) {
    super();
  }
  _transform(chunk: Buffer, _enc: BufferEncoding, cb: TransformCallback) {
    this.bytes += chunk.length;
    if (this.bytes > this.limit) {
      cb(new StorageError("Chunk is larger than expected", 400, "bad_chunk"));
      return;
    }
    this.hash?.update(chunk);
    cb(null, chunk);
  }
}

/**
 * Stream one chunk's request body straight into the upload's data file at its offset.
 * Idempotent: a chunk that is already stored is acknowledged without reading the body.
 */
export async function writeChunk(
  meta: UploadMeta,
  index: number,
  body: ReadableStream<Uint8Array> | null,
  contentLength: string | null,
): Promise<{ already: boolean; received: number }> {
  if (!Number.isSafeInteger(index) || index < 0 || index >= meta.totalChunks) {
    throw new StorageError("Chunk index out of range", 400, "bad_index");
  }
  const dir = uploadDir(meta.uploadId);
  const marker = path.join(dir, "ok", String(index));
  if (await exists(marker)) {
    await body?.cancel().catch(() => {});
    return { already: true, received: (await receivedChunks(meta)).length };
  }
  if (!body) throw new StorageError("Empty chunk", 400, "bad_chunk");
  const expected = expectedChunkBytes(meta, index);
  if (contentLength !== null && contentLength !== "" && Number(contentLength) !== expected) {
    await body.cancel().catch(() => {});
    throw new StorageError(`Chunk ${index} must be exactly ${expected} bytes`, 400, "bad_chunk");
  }

  const lockKey = `${meta.uploadId}:${index}`;
  if (chunkLocks.has(lockKey)) {
    await body.cancel().catch(() => {});
    throw new StorageError("This chunk is already being uploaded", 409, "busy");
  }
  chunkLocks.add(lockKey);

  // Hash on the fly only when this is exactly the next chunk in order.
  let hs = hashes.get(meta.uploadId);
  if (hs && (hs.busy || hs.next !== index)) {
    hashes.delete(meta.uploadId); // out of order: fall back to a full read at completion
    hs = undefined;
  }
  if (hs) hs.busy = true;

  const gate = new ByteGate(expected, hs?.hash);
  try {
    const src = Readable.fromWeb(body as unknown as NodeWebReadableStream<Uint8Array>, { highWaterMark: 64 * 1024 });
    const dst = createWriteStream(path.join(dir, "data"), {
      flags: "r+",
      start: index * meta.chunkSize,
      highWaterMark: 64 * 1024,
    });
    await pipeline(src, gate, dst);
    if (gate.bytes !== expected) {
      throw new StorageError(`Chunk ${index} was incomplete (${gate.bytes} of ${expected} bytes)`, 400, "bad_chunk");
    }
    if (index === 0) {
      const head = await readHead(path.join(dir, "data"));
      if (!sniffMatches(head, meta.mime)) {
        await cancelUpload(meta);
        throw new StorageError("The file contents do not match its type. Only real audio, video or image files are accepted.", 415, "bad_magic");
      }
    }
    await fs.writeFile(marker, "");
    if (hs) {
      hs.next++;
      hs.busy = false;
    }
  } catch (e) {
    hashes.delete(meta.uploadId);
    if (e instanceof StorageError) throw e;
    const code = (e as NodeJS.ErrnoException)?.code;
    if (code === "ENOSPC") throw new StorageError("The server ran out of disk space", 507, "no_space");
    if (code === "ENOENT") throw new StorageError("This upload has expired or was cancelled. Start it again.", 404, "no_upload");
    throw new StorageError("The chunk upload was interrupted", 400, "interrupted");
  } finally {
    chunkLocks.delete(lockKey);
  }
  return { already: false, received: (await receivedChunks(meta)).length };
}

export async function cancelUpload(meta: UploadMeta): Promise<void> {
  hashes.delete(meta.uploadId);
  await fs.rm(uploadDir(meta.uploadId), { recursive: true, force: true });
}

export async function hashFile(abs: string): Promise<string> {
  const h = createHash("sha256");
  for await (const c of createReadStream(abs, { highWaterMark: 64 * 1024 })) h.update(c as Buffer);
  return h.digest("hex");
}

export interface AssembledUpload {
  meta: UploadMeta;
  /** absolute path of the verified file, still inside .incoming */
  dataPath: string;
  sha256: string;
  /** must be called when the caller is done (success or failure) */
  release(): void;
}

/**
 * Verify an upload is complete: every chunk present, exact size, magic bytes, sha256.
 * The caller moves `dataPath` into its final place, then calls `discardUpload` + `release`.
 */
export async function assembleUpload(meta: UploadMeta): Promise<AssembledUpload> {
  if (completing.has(meta.uploadId)) throw new StorageError("This upload is already being finished", 409, "busy");
  completing.add(meta.uploadId);
  const release = () => completing.delete(meta.uploadId);
  try {
    const got = await receivedChunks(meta);
    if (got.length !== meta.totalChunks) {
      const missing: number[] = [];
      const set = new Set(got);
      for (let i = 0; i < meta.totalChunks && missing.length < 10; i++) if (!set.has(i)) missing.push(i);
      throw new StorageError(`Upload is incomplete: missing chunk(s) ${missing.join(", ")}`, 409, "incomplete");
    }
    const dataPath = path.join(uploadDir(meta.uploadId), "data");
    const st = await fs.stat(dataPath).catch(() => null);
    if (!st) throw new StorageError("This upload has expired or was cancelled. Start it again.", 404, "no_upload");
    if (st.size !== meta.size) {
      throw new StorageError(`Size mismatch: expected ${meta.size} bytes, got ${st.size}`, 409, "bad_size");
    }
    if (!sniffMatches(await readHead(dataPath), meta.mime)) {
      throw new StorageError("The file contents do not match its type", 415, "bad_magic");
    }
    const hs = hashes.get(meta.uploadId);
    const sha256 = hs && !hs.busy && hs.next === meta.totalChunks ? hs.hash.digest("hex") : await hashFile(dataPath);
    hashes.delete(meta.uploadId);
    return { meta, dataPath, sha256, release };
  } catch (e) {
    release();
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Video pipeline work space (.work) + atomic replacement
// ---------------------------------------------------------------------------

export const WORK = ".work";
const WORK_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,120}$/;

/** Absolute path of a temp file inside STORAGE_DIR/.work (same filesystem as the media files). */
export async function workPath(name: string): Promise<string> {
  if (!WORK_NAME_RE.test(name) || name.includes("..")) throw new StorageError("Invalid work file name", 500, "internal");
  await ensureDir(resolveInside(WORK, { allowHidden: true }));
  return resolveInside(`${WORK}/${name}`, { allowHidden: true });
}

/** Empty .work (left-overs of a crashed job). Only call when no job is running. */
export async function cleanupWorkDir(): Promise<number> {
  let dir: string;
  try {
    dir = resolveInside(WORK, { allowHidden: true });
  } catch {
    return 0;
  }
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  let n = 0;
  for (const name of names) {
    if (!WORK_NAME_RE.test(name)) continue;
    await fs.rm(path.join(dir, name), { force: true, recursive: true }).then(
      () => n++,
      () => {},
    );
  }
  return n;
}

/** Free bytes on the STORAGE_DIR filesystem, or null when the platform cannot tell. */
export async function freeBytes(): Promise<number | null> {
  try {
    const root = storageRoot();
    await ensureDir(root);
    const st = await fs.statfs(root);
    const free = Number(st.bavail) * Number(st.bsize);
    return Number.isFinite(free) ? free : null;
  } catch {
    return null;
  }
}

async function renameRetry(from: string, to: string): Promise<void> {
  // Windows refuses to replace a file another handle has open (EPERM/EBUSY): retry briefly.
  for (let i = 0; ; i++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (i >= 4 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) throw e;
      await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    }
  }
}

/**
 * Atomically replace `targetAbs` with `newAbs` (both inside STORAGE_DIR). The old file is kept
 * as a hard link in .work until `commit()` (deletes it) or `rollback()` (puts it back).
 * On POSIX the target path always holds a complete file, old or new, even if we crash.
 */
export async function replaceFileAtomic(
  targetAbs: string,
  newAbs: string,
): Promise<{ commit(): Promise<void>; rollback(): Promise<void> }> {
  const backup = await workPath(`orig-${randomBytes(8).toString("hex")}`);
  let linked = false;
  try {
    await fs.link(targetAbs, backup);
    linked = true;
  } catch {
    linked = false;
  }
  if (linked) {
    try {
      await renameRetry(newAbs, targetAbs);
    } catch (e) {
      await fs.unlink(backup).catch(() => {});
      throw e;
    }
  } else {
    // No hard links on this filesystem: short window where the target is missing.
    await renameRetry(targetAbs, backup);
    try {
      await renameRetry(newAbs, targetAbs);
    } catch (e) {
      await fs.rename(backup, targetAbs).catch((err) => console.error("[storage] restore after failed replace failed", err));
      throw e;
    }
  }
  let done = false;
  return {
    async commit() {
      if (done) return;
      done = true;
      await fs.unlink(backup).catch(() => {});
    },
    async rollback() {
      if (done) return;
      done = true;
      await renameRetry(backup, targetAbs).catch((err) => console.error("[storage] replace rollback failed", err));
    },
  };
}

/** Remove the (now empty) .incoming session folder after the data file was moved away. */
export async function discardUpload(uploadId: string): Promise<void> {
  hashes.delete(uploadId);
  await fs.rm(uploadDir(uploadId), { recursive: true, force: true }).catch(() => {});
}
