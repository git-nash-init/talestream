/**
 * Media probing (server only). Owned by MEDIA2.
 * - probeMedia(): duration + first video/audio codec via ffprobe JSON, falling back to parsing
 *   `ffmpeg -i` output when ffprobe is unavailable.
 * - isFaststart(): reads only the top-level ISO-BMFF box headers (a few bytes) to tell whether
 *   `moov` comes before `mdat`. No external process.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { FfmpegError, lastLine, requireBinaries, runBinary } from "./ffmpeg";

export interface ProbeResult {
  durationSec: number | null;
  formatName: string;
  video: { codec: string; width: number | null; height: number | null } | null;
  audio: { codec: string; channels: number | null; bitRate: number | null } | null;
  audioStreams: number;
  videoStreams: number;
}

function assertOwnPath(p: string) {
  if (!path.isAbsolute(p) || p.startsWith("-") || p.includes("\0")) throw new FfmpegError("Refusing a non-absolute media path");
}

function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  channels?: number;
  bit_rate?: string;
  duration?: string;
  width?: number;
  height?: number;
  disposition?: { attached_pic?: number };
}

export async function probeMedia(abs: string): Promise<ProbeResult> {
  assertOwnPath(abs);
  const bins = await requireBinaries();
  if (bins.ffprobe) {
    const r = await runBinary(
      bins.ffprobe,
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", abs],
      { timeoutMs: 120_000, captureStdout: true, lowPriority: true },
    );
    if (r.code === 0 && r.stdout) {
      try {
        const j = JSON.parse(r.stdout) as { format?: { duration?: string; format_name?: string }; streams?: FfprobeStream[] };
        const streams = j.streams ?? [];
        const vids = streams.filter((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
        const auds = streams.filter((s) => s.codec_type === "audio");
        const dur = num(j.format?.duration) ?? num(vids[0]?.duration) ?? num(auds[0]?.duration);
        return {
          durationSec: dur,
          formatName: String(j.format?.format_name ?? ""),
          video: vids[0] ? { codec: String(vids[0].codec_name ?? ""), width: num(vids[0].width), height: num(vids[0].height) } : null,
          audio: auds[0]
            ? { codec: String(auds[0].codec_name ?? ""), channels: num(auds[0].channels), bitRate: num(auds[0].bit_rate) }
            : null,
          audioStreams: auds.length,
          videoStreams: vids.length,
        };
      } catch {
        /* fall through to the ffmpeg parser */
      }
    }
  }
  return probeWithFfmpeg(bins.ffmpeg, abs);
}

/** `ffmpeg -i file` exits non-zero ("no output file") but prints the stream table on stderr. */
export async function probeWithFfmpeg(ffmpeg: string, abs: string): Promise<ProbeResult> {
  const r = await runBinary(ffmpeg, ["-hide_banner", "-nostdin", "-i", abs], { timeoutMs: 120_000, lowPriority: true });
  const err = r.stderr;
  if (!/Input #0/.test(err)) throw new FfmpegError(`Could not read the file: ${lastLine(err) || "unknown format"}`);
  const fmt = /Input #0, ([^,]+(?:,[^,\s]+)*), from/.exec(err)?.[1] ?? "";
  const d = /Duration: (\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(err);
  const durationSec = d ? num(Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3])) : null;
  const vids = [...err.matchAll(/Stream #\d+:\d+[^:]*: Video: (\w+)([^\n]*)/g)].filter((m) => !/attached pic/.test(m[2]));
  const auds = [...err.matchAll(/Stream #\d+:\d+[^:]*: Audio: (\w+)([^\n]*)/g)];
  const a = auds[0];
  let channels: number | null = null;
  let bitRate: number | null = null;
  if (a) {
    if (/\bstereo\b/.test(a[2])) channels = 2;
    else if (/\bmono\b/.test(a[2])) channels = 1;
    const br = /(\d+) kb\/s/.exec(a[2]);
    if (br) bitRate = Number(br[1]) * 1000;
  }
  return {
    durationSec,
    formatName: fmt,
    video: vids[0]
      ? (() => {
          const wh = /(\d{2,5})x(\d{2,5})/.exec(vids[0][2]);
          return { codec: vids[0][1], width: wh ? Number(wh[1]) : null, height: wh ? Number(wh[2]) : null };
        })()
      : null,
    audio: a ? { codec: a[1], channels, bitRate } : null,
    audioStreams: auds.length,
    videoStreams: vids.length,
  };
}

/**
 * true  -> ISO-BMFF with `moov` before `mdat` (already streamable)
 * false -> ISO-BMFF with `mdat` first (needs the remux)
 * null  -> not an ISO-BMFF file (e.g. WebM) or unreadable
 */
export async function isFaststart(abs: string): Promise<boolean | null> {
  let fh: fs.FileHandle;
  try {
    fh = await fs.open(abs, "r");
  } catch {
    return null;
  }
  try {
    const size = (await fh.stat()).size;
    const buf = Buffer.alloc(16);
    let pos = 0;
    for (let i = 0; i < 2000 && pos + 8 <= size; i++) {
      const { bytesRead } = await fh.read(buf, 0, 16, pos);
      if (bytesRead < 8) return null;
      let boxSize = buf.readUInt32BE(0);
      const type = buf.toString("latin1", 4, 8);
      if (!/^[\x20-\x7e]{4}$/.test(type)) return null;
      if (i === 0 && !["ftyp", "moov", "mdat", "wide", "free", "skip", "pnot"].includes(type)) return null;
      if (type === "moov") return true;
      if (type === "mdat") return false;
      if (boxSize === 1) {
        if (bytesRead < 16) return null;
        boxSize = Number(buf.readBigUInt64BE(8));
      } else if (boxSize === 0) {
        return null; // box runs to EOF without moov/mdat seen
      }
      if (boxSize < 8) return null;
      pos += boxSize;
    }
    return null;
  } finally {
    await fh.close().catch(() => {});
  }
}
