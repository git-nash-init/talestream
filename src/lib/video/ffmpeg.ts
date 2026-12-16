/**
 * ffmpeg / ffprobe binary resolution and safe process spawning (server only). Owned by MEDIA2.
 *
 * - Binaries come from the bundled `ffmpeg-static` / `ffprobe-static` packages (looked up on disk
 *   under `<cwd>/node_modules`, never `require`d, so bundlers cannot rewrite their paths), with
 *   `ffmpeg` / `ffprobe` on PATH as the fallback. Optional overrides: FFMPEG_BIN / FFPROBE_BIN
 *   (FFMPEG_BIN is the variable ffmpeg-static itself honours).
 * - On Linux the bundled binary is chmod 0o755'd (in try/catch) in case the deploy lost the x bit.
 * - Processes are spawned with an argument ARRAY, never a shell string, and only ever receive
 *   absolute paths that our own code generated. No user input reaches the arguments.
 * - Every job is `-threads 1`, low CPU priority, with a hard timeout.
 *
 * No imports from "@/..." so this file can be compiled and tested standalone.
 */
import { spawn } from "node:child_process";
import { accessSync, chmodSync, constants as FS, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export type BinSource = "env" | "bundled" | "path";

export interface FfmpegPaths {
  ffmpeg: string;
  ffmpegSource: BinSource;
  ffprobe: string | null;
  ffprobeSource: BinSource | null;
}

export interface FfmpegHealth {
  ok: boolean;
  version?: string;
  error?: string;
  ffmpeg?: string;
  ffprobe?: string | null;
}

const IS_WIN = process.platform === "win32";
const exe = (name: string) => (IS_WIN ? `${name}.exe` : name);

interface Candidate {
  bin: string;
  source: BinSource;
}

function ffmpegCandidates(): Candidate[] {
  const out: Candidate[] = [];
  const env = process.env.FFMPEG_BIN;
  if (env && path.isAbsolute(env)) out.push({ bin: env, source: "env" });
  out.push({ bin: path.join(process.cwd(), "node_modules", "ffmpeg-static", exe("ffmpeg")), source: "bundled" });
  out.push({ bin: exe("ffmpeg"), source: "path" });
  return out;
}

function ffprobeCandidates(): Candidate[] {
  const out: Candidate[] = [];
  const env = process.env.FFPROBE_BIN;
  if (env && path.isAbsolute(env)) out.push({ bin: env, source: "env" });
  out.push({
    bin: path.join(process.cwd(), "node_modules", "ffprobe-static", "bin", process.platform, process.arch, exe("ffprobe")),
    source: "bundled",
  });
  out.push({ bin: exe("ffprobe"), source: "path" });
  return out;
}

/** True when an absolute binary exists; on POSIX also makes sure it is executable. */
function usableFile(p: string): boolean {
  try {
    if (!statSync(p).isFile()) return false;
  } catch {
    return false;
  }
  if (IS_WIN) return true;
  try {
    accessSync(p, FS.X_OK);
    return true;
  } catch {
    try {
      chmodSync(p, 0o755);
      accessSync(p, FS.X_OK);
      return true;
    } catch {
      return false;
    }
  }
}

function firstUsable(cands: Candidate[]): Candidate | null {
  for (const c of cands) {
    if (c.source === "path") return c; // resolved by the OS at spawn time
    if (usableFile(c.bin)) return c;
  }
  return null;
}

/** Best guess of the binaries to use, without spawning anything. */
export function getFfmpegPaths(): FfmpegPaths {
  const v = verified();
  if (v.paths) return v.paths;
  const f = firstUsable(ffmpegCandidates())!;
  const p = firstUsable(ffprobeCandidates());
  return { ffmpeg: f.bin, ffmpegSource: f.source, ffprobe: p?.bin ?? null, ffprobeSource: p?.source ?? null };
}

// ---------------------------------------------------------------------------
// Spawning
// ---------------------------------------------------------------------------

export interface RunResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export class FfmpegError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FfmpegError";
  }
}

const MAX_CAPTURE = 64 * 1024;

function assertSafeArgs(args: string[]) {
  for (const a of args) {
    if (typeof a !== "string" || a.includes("\0")) throw new FfmpegError("Invalid ffmpeg argument");
  }
}

/**
 * Run a binary with an argument array (no shell). stdout is captured only when asked
 * (ffprobe JSON); stderr keeps its last 64 KiB for error messages.
 */
export function runBinary(
  bin: string,
  args: string[],
  opts: { timeoutMs: number; captureStdout?: boolean; lowPriority?: boolean } = { timeoutMs: 60_000 },
): Promise<RunResult> {
  assertSafeArgs(args);
  return new Promise((resolve, reject) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(bin, args, {
        shell: false,
        windowsHide: true,
        stdio: ["ignore", opts.captureStdout ? "pipe" : "ignore", "pipe"],
      });
    } catch (e) {
      reject(e);
      return;
    }
    if (opts.lowPriority && child.pid) {
      try {
        os.setPriority(child.pid, 10);
      } catch {
        /* not permitted: fine */
      }
    }
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (d: string) => {
      if (stdout.length < 8 * MAX_CAPTURE) stdout += d;
    });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (d: string) => {
      stderr += d;
      if (stderr.length > MAX_CAPTURE) stderr = stderr.slice(-MAX_CAPTURE);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        /* already gone */
      }
    }, opts.timeoutMs);
    child.once("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.once("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, timedOut });
    });
  });
}

/** Last meaningful stderr line, trimmed for a short status message. */
export function lastLine(stderr: string, max = 200): string {
  const lines = stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (lines[lines.length - 1] ?? "").slice(0, max);
}

// ---------------------------------------------------------------------------
// Verified resolution + health
// ---------------------------------------------------------------------------

interface VerifiedState {
  paths?: FfmpegPaths;
  version?: string;
  failedAt?: number;
  error?: string;
  inflight?: Promise<FfmpegHealth>;
}
const g = globalThis as unknown as { __tsFfmpeg?: VerifiedState };
const verified = (): VerifiedState => (g.__tsFfmpeg ??= {});

async function tryVersion(bin: string): Promise<string | null> {
  try {
    const r = await runBinary(bin, ["-hide_banner", "-version"], { timeoutMs: 15_000, captureStdout: true });
    if (r.code !== 0) return null;
    const first = (r.stdout || r.stderr).split(/\r?\n/)[0]?.trim() ?? "";
    return first || "unknown version";
  } catch {
    return null;
  }
}

async function verify(): Promise<FfmpegHealth> {
  const errors: string[] = [];
  let ff: { c: Candidate; version: string } | null = null;
  for (const c of ffmpegCandidates()) {
    if (c.source !== "path" && !usableFile(c.bin)) {
      errors.push(`${c.source}: not found or not executable at ${c.bin}`);
      continue;
    }
    const v = await tryVersion(c.bin);
    if (v) {
      ff = { c, version: v };
      break;
    }
    errors.push(`${c.source}: ${c.bin} did not run`);
  }
  if (!ff) {
    const st = verified();
    st.failedAt = Date.now();
    st.error = `no working ffmpeg (${errors.join("; ")})`;
    return { ok: false, error: st.error };
  }
  let probe: Candidate | null = null;
  for (const c of ffprobeCandidates()) {
    if (c.source !== "path" && !usableFile(c.bin)) continue;
    if (await tryVersion(c.bin)) {
      probe = c;
      break;
    }
  }
  const paths: FfmpegPaths = {
    ffmpeg: ff.c.bin,
    ffmpegSource: ff.c.source,
    ffprobe: probe?.bin ?? null,
    ffprobeSource: probe?.source ?? null,
  };
  const st = verified();
  st.paths = paths;
  st.version = ff.version;
  st.failedAt = undefined;
  st.error = undefined;
  return { ok: true, version: ff.version, ffmpeg: paths.ffmpeg, ffprobe: paths.ffprobe };
}

/** Spawns `ffmpeg -version` (once; cached). Never throws. */
export async function ffmpegHealth(force = false): Promise<FfmpegHealth> {
  const st = verified();
  if (!force && st.paths && st.version) {
    return { ok: true, version: st.version, ffmpeg: st.paths.ffmpeg, ffprobe: st.paths.ffprobe };
  }
  if (!force && st.failedAt && Date.now() - st.failedAt < 60_000) return { ok: false, error: st.error };
  if (!st.inflight) {
    st.inflight = verify()
      .catch((e): FfmpegHealth => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
      .finally(() => {
        st.inflight = undefined;
      });
  }
  return st.inflight;
}

/** Verified binaries or a clear error. */
export async function requireBinaries(): Promise<FfmpegPaths> {
  const h = await ffmpegHealth();
  const st = verified();
  if (!h.ok || !st.paths) throw new FfmpegError(`ffmpeg unavailable: ${h.error ?? "unknown error"}`.slice(0, 280));
  return st.paths;
}

// ---------------------------------------------------------------------------
// Operations (stream copy only for video; never re-encode video)
// ---------------------------------------------------------------------------

const HOUR = 60 * 60 * 1000;

function assertOwnPath(p: string) {
  // Only absolute paths our code generated: never anything that could be read as an option.
  if (!path.isAbsolute(p) || p.startsWith("-") || p.includes("\0")) throw new FfmpegError("Refusing a non-absolute media path");
}

const BASE = ["-hide_banner", "-nostdin", "-loglevel", "error", "-y"];

/**
 * Lossless faststart remux: every video/audio stream copied, moov atom moved to the front.
 * `container` picks the muxer so .mov stays QuickTime and .mp4 stays MP4.
 */
export async function remuxFaststart(input: string, output: string, container: "mp4" | "mov", timeoutMs = 3 * HOUR): Promise<void> {
  assertOwnPath(input);
  assertOwnPath(output);
  const { ffmpeg } = await requireBinaries();
  const args = [
    ...BASE,
    "-threads", "1",
    "-i", input,
    "-map", "0:v?",
    "-map", "0:a?",
    "-c", "copy",
    "-map_metadata", "0",
    "-threads", "1",
    "-movflags", "+faststart",
    "-f", container,
    output,
  ];
  const r = await runBinary(ffmpeg, args, { timeoutMs, lowPriority: true });
  if (r.timedOut) throw new FfmpegError("Remux timed out");
  if (r.code !== 0) throw new FfmpegError(`Remux failed: ${lastLine(r.stderr) || `exit ${r.code ?? r.signal}`}`);
}

/**
 * Matroska (.mkv) -> MP4 (faststart) so every browser can play and seek it.
 * Video is always stream-copied (lossless). The first audio track is copied when it is AAC/MP3,
 * otherwise encoded to 192 kb/s AAC (cheap). Subtitles/attachments/chapters are dropped.
 */
export async function convertMkvToMp4(
  input: string,
  output: string,
  opts: { hasAudio: boolean; copyAudio: boolean },
  timeoutMs = 3 * HOUR,
): Promise<void> {
  assertOwnPath(input);
  assertOwnPath(output);
  const { ffmpeg } = await requireBinaries();
  const args = [
    ...BASE,
    "-threads", "1",
    "-i", input,
    "-map", "0:v:0",
    ...(opts.hasAudio ? ["-map", "0:a:0"] : []),
    "-sn", "-dn",
    "-c:v", "copy",
    ...(opts.hasAudio ? (opts.copyAudio ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k", "-ac", "2"]) : []),
    "-map_metadata", "0",
    "-map_chapters", "-1",
    "-threads", "1",
    "-movflags", "+faststart",
    "-f", "mp4",
    output,
  ];
  const r = await runBinary(ffmpeg, args, { timeoutMs, lowPriority: true });
  if (r.timedOut) throw new FfmpegError("MKV conversion timed out");
  if (r.code !== 0) throw new FfmpegError(`MKV conversion failed: ${lastLine(r.stderr) || `exit ${r.code ?? r.signal}`}`);
}

export interface PictureArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Finds the real picture inside a video that has black bars baked in (for example a portrait clip
 * inside a 16:9 file). Runs ffmpeg's cropdetect on up to 3 short samples and returns the union of what
 * it found. Returns null when nothing usable was detected. Never throws for a bad sample.
 */
export async function detectPictureArea(
  input: string,
  durationSec: number | null,
  frameW: number,
  frameH: number,
): Promise<PictureArea | null> {
  assertOwnPath(input);
  const { ffmpeg } = await requireBinaries();
  const dur = durationSec && durationSec > 0 ? durationSec : 0;
  const points = dur > 30 ? [dur * 0.12, dur * 0.4, dur * 0.7] : dur > 6 ? [dur * 0.2, dur * 0.6] : [0];
  let box: { x1: number; y1: number; x2: number; y2: number } | null = null;
  for (const t of points) {
    const args = [
      "-hide_banner", "-nostdin", "-loglevel", "info", "-threads", "1",
      "-ss", t.toFixed(2), "-i", input, "-t", "3", "-an", "-sn",
      "-vf", "cropdetect=limit=24:round=2",
      "-f", "null", "-",
    ];
    try {
      const r = await runBinary(ffmpeg, args, { timeoutMs: 90_000, lowPriority: true });
      const all = [...r.stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
      const m = all[all.length - 1];
      if (!m) continue;
      const w = Number(m[1]), h = Number(m[2]), x = Number(m[3]), y = Number(m[4]);
      if (w < 16 || h < 16 || x + w > frameW + 2 || y + h > frameH + 2) continue;
      box = box
        ? { x1: Math.min(box.x1, x), y1: Math.min(box.y1, y), x2: Math.max(box.x2, x + w), y2: Math.max(box.y2, y + h) }
        : { x1: x, y1: y, x2: x + w, y2: y + h };
    } catch {
      /* skip this sample */
    }
  }
  if (!box) return null;
  const area = { x: box.x1, y: box.y1, w: Math.min(frameW, box.x2) - box.x1, h: Math.min(frameH, box.y2) - box.y1 };
  // A "crop" that is almost the whole frame is just the frame.
  if (area.w >= frameW * 0.97 && area.h >= frameH * 0.97) return { x: 0, y: 0, w: frameW, h: frameH };
  return area;
}

/**
 * A short silent preview clip (stream copy, no re-encode): `lenSec` seconds starting at `startSec`.
 * Used by the home-page carousel. Starts at the keyframe at or before `startSec`.
 */
export async function makePreviewClip(input: string, output: string, startSec: number, lenSec = 8, timeoutMs = 10 * 60_000): Promise<void> {
  assertOwnPath(input);
  assertOwnPath(output);
  const { ffmpeg } = await requireBinaries();
  const args = [
    ...BASE,
    "-threads", "1",
    "-ss", Math.max(0, startSec).toFixed(2),
    "-i", input,
    "-t", String(lenSec),
    "-map", "0:v:0",
    "-an", "-sn", "-dn",
    "-c:v", "copy",
    "-avoid_negative_ts", "make_zero",
    "-threads", "1",
    "-movflags", "+faststart",
    "-f", "mp4",
    output,
  ];
  const r = await runBinary(ffmpeg, args, { timeoutMs, lowPriority: true });
  if (r.timedOut) throw new FfmpegError("Preview clip timed out");
  if (r.code !== 0) throw new FfmpegError(`Preview clip failed: ${lastLine(r.stderr) || `exit ${r.code ?? r.signal}`}`);
}

/**
 * Audio-only .m4a (MP4 container, faststart). `copy` keeps an AAC track bit-exact; otherwise the
 * first audio track is encoded to 96 kb/s stereo AAC. A failed copy falls back to encoding.
 */
export async function extractAudio(
  input: string,
  output: string,
  copy: boolean,
  timeoutMs = 2 * HOUR,
): Promise<{ copied: boolean }> {
  assertOwnPath(input);
  assertOwnPath(output);
  const { ffmpeg } = await requireBinaries();
  const build = (c: boolean) => [
    ...BASE,
    "-threads", "1",
    "-i", input,
    "-map", "0:a:0",
    "-vn", "-sn", "-dn",
    ...(c ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "96k", "-ac", "2"]),
    "-map_metadata", "0",
    "-threads", "1",
    "-movflags", "+faststart",
    "-f", "mp4",
    output,
  ];
  if (copy) {
    const r = await runBinary(ffmpeg, build(true), { timeoutMs, lowPriority: true });
    if (r.timedOut) throw new FfmpegError("Audio extraction timed out");
    if (r.code === 0) return { copied: true };
  }
  const r = await runBinary(ffmpeg, build(false), { timeoutMs, lowPriority: true });
  if (r.timedOut) throw new FfmpegError("Audio extraction timed out");
  if (r.code !== 0) throw new FfmpegError(`Audio extraction failed: ${lastLine(r.stderr) || `exit ${r.code ?? r.signal}`}`);
  return { copied: false };
}
