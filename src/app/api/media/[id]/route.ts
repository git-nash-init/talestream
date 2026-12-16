/**
 * Public media streaming: GET/HEAD /api/media/<id>
 * - HTTP Range (single range, suffix ranges), 206 / 416, If-Range
 * - ETag / Last-Modified, 304 on If-None-Match / If-Modified-Since
 * - Access: covers of published shows and free published episodes are public; paid published
 *   episodes need a subscriber (or admin); drafts / unattached files need an admin. A derived
 *   audio-only track follows the episode(s) that reference it via episodes.audio_media_id.
 * - Caching: immutable for public media with final bytes (ETag = sha256), private otherwise.
 * - Only ever serves files that resolve (after symlinks) inside STORAGE_DIR.
 * Memory: pull-based stream, 64 KiB reads, at most two reads buffered per response.
 */
import fs from "node:fs/promises";
import { unstable_rethrow } from "next/navigation";
import { getMediaForServe } from "@/lib/db/media";
import { getAdmin, getViewer } from "@/lib/auth/session";
import { resolveServable } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

const READ_SIZE = 64 * 1024;

function plain(status: number, msg: string, extra: Record<string, string> = {}): Response {
  return new Response(msg, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra },
  });
}

type Range = { start: number; end: number } | "unsatisfiable" | null;

/** Parse a single `bytes=` range. Returns null to ignore the header (serve 200). */
function parseRange(header: string, size: number): Range {
  const m = /^bytes=(.+)$/i.exec(header.trim());
  if (!m) return null;
  const parts = m[1].split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length !== 1) return null; // multipart ranges: we answer with the full body
  const r = /^(\d*)-(\d*)$/.exec(parts[0]);
  if (!r || (r[1] === "" && r[2] === "")) return null;
  if (r[1] === "") {
    const n = Number(r[2]);
    if (!Number.isSafeInteger(n)) return null;
    if (n === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(r[1]);
  const endRaw = r[2] === "" ? size - 1 : Number(r[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(endRaw)) return null;
  if (r[2] !== "" && endRaw < start) return null;
  if (start >= size) return "unsatisfiable";
  return { start, end: Math.min(endRaw, size - 1) };
}

function etagMatches(header: string, etag: string): boolean {
  if (header.trim() === "*") return true;
  const bare = etag.replace(/^W\//, "");
  return header.split(",").some((t) => t.trim().replace(/^W\//, "") === bare);
}

function fileBody(fh: fs.FileHandle, start: number, end: number): ReadableStream<Uint8Array> {
  let pos = start;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await fh.close().catch(() => {});
  };
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const remaining = end - pos + 1;
          if (remaining <= 0) {
            await close();
            controller.close();
            return;
          }
          const n = Math.min(READ_SIZE, remaining);
          const buf = Buffer.allocUnsafe(n);
          const { bytesRead } = await fh.read(buf, 0, n, pos);
          if (bytesRead === 0) {
            await close();
            controller.error(new Error("File shrank while streaming"));
            return;
          }
          pos += bytesRead;
          controller.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead));
        } catch (e) {
          await close();
          controller.error(e);
        }
      },
      async cancel() {
        await close();
      },
    },
    { highWaterMark: 2 },
  );
}

async function handle(req: Request, ctx: Ctx, head: boolean): Promise<Response> {
  try {
    const { id: rawId } = await ctx.params;
    if (!/^\d{1,15}$/.test(rawId)) return plain(404, "Not found");
    const media = await getMediaForServe(Number(rawId));
    if (!media) return plain(404, "Not found");

    // ---- access ----
    if (media.access === "subscriber") {
      const viewer = await getViewer();
      if (!viewer?.isSubscriber) {
        const admin = await getAdmin();
        if (!admin) return viewer ? plain(403, "Subscription required") : plain(401, "Sign in to play this episode");
      }
    } else if (media.access === "admin") {
      const admin = await getAdmin();
      if (!admin) return plain(404, "Not found");
    }

    // ---- file ----
    let abs: string | null;
    try {
      abs = await resolveServable(media.relPath);
    } catch {
      abs = null;
    }
    if (!abs) return plain(404, "File missing");
    const st = await fs.stat(abs).catch(() => null);
    if (!st || !st.isFile()) return plain(404, "File missing");

    const size = st.size;
    const etag = media.sha256
      ? `"${media.sha256.slice(0, 40)}"`
      : `"${size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const lastModified = new Date(Math.floor(st.mtimeMs / 1000) * 1000);
    const safeName = media.storedName.replace(/[^A-Za-z0-9._-]/g, "_");
    // The URL is id-based (a rename never changes it) and the ETag is the content sha256, so
    // public free media whose bytes are final may be cached as immutable. A video still waiting
    // for its faststart remux will change once: revalidate it every time instead.
    const cacheControl =
      media.access !== "public"
        ? "private, max-age=0"
        : media.sha256 && !media.mayChange
          ? "public, max-age=86400, immutable"
          : "public, max-age=0, must-revalidate";

    const headers: Record<string, string> = {
      "Content-Type": media.mime,
      "Accept-Ranges": "bytes",
      ETag: etag,
      "Last-Modified": lastModified.toUTCString(),
      "Cache-Control": cacheControl,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-site",
    };
    if (media.access !== "public") headers["Vary"] = "Cookie";

    // ---- conditional GET ----
    const inm = req.headers.get("if-none-match");
    const ims = req.headers.get("if-modified-since");
    if (inm ? etagMatches(inm, etag) : ims && !Number.isNaN(Date.parse(ims)) && lastModified.getTime() <= Date.parse(ims)) {
      const h304 = { ...headers };
      delete h304["Content-Type"];
      delete h304["Content-Disposition"];
      return new Response(null, { status: 304, headers: h304 });
    }

    // ---- range ----
    let range: Range = null;
    const rangeHeader = req.headers.get("range");
    if (rangeHeader) {
      const ifRange = req.headers.get("if-range");
      let honour = true;
      if (ifRange) {
        const v = ifRange.trim();
        if (v.startsWith('"') || v.startsWith("W/")) honour = !v.startsWith("W/") && v === etag;
        else honour = !Number.isNaN(Date.parse(v)) && Date.parse(v) === lastModified.getTime();
      }
      if (honour) range = parseRange(rangeHeader, size);
    }

    if (range === "unsatisfiable") {
      return new Response(null, {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${size}`, "Content-Length": "0" },
      });
    }

    const start = range ? range.start : 0;
    const end = range ? range.end : size - 1;
    const length = size === 0 ? 0 : end - start + 1;
    headers["Content-Length"] = String(length);
    const status = range ? 206 : 200;
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;

    if (head || length === 0) return new Response(null, { status, headers });

    const fh = await fs.open(abs, "r");
    return new Response(fileBody(fh, start, end), { status, headers });
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : String(e);
    if (/not configured/i.test(msg)) return plain(503, "Media is unavailable right now");
    console.error("[media stream]", e);
    return plain(500, "Could not read this file");
  }
}

export async function GET(req: Request, ctx: Ctx) {
  return handle(req, ctx, false);
}

export async function HEAD(req: Request, ctx: Ctx) {
  return handle(req, ctx, true);
}
