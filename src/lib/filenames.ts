/**
 * Pure filename / media-type helpers. Safe to import from client and server code
 * (no Node APIs, no imports). Owned by the MEDIA agent.
 */

export type MediaKind = "audio" | "video" | "image";

/** Upload chunk size in bytes (4 MiB). Must stay below the proxy body buffer limit (10 MB). */
export const CHUNK_SIZE = 4 * 1024 * 1024;

/** Per-kind size caps in bytes. */
export const MAX_BYTES: Record<MediaKind, number> = {
  audio: 1024 * 1024 * 1024,
  video: 10 * 1024 * 1024 * 1024,
  image: 15 * 1024 * 1024,
};

/** Smallest file we accept (anything smaller cannot be a real media file). */
export const MIN_BYTES = 16;

/** Canonical allow-listed MIME types -> kind + stored extension. */
export const ALLOWED_MIME: Record<string, { kind: MediaKind; ext: string }> = {
  "audio/mpeg": { kind: "audio", ext: "mp3" },
  "audio/mp4": { kind: "audio", ext: "m4a" },
  "audio/x-m4a": { kind: "audio", ext: "m4a" },
  "audio/wav": { kind: "audio", ext: "wav" },
  "audio/ogg": { kind: "audio", ext: "ogg" },
  "audio/webm": { kind: "audio", ext: "webm" },
  "audio/flac": { kind: "audio", ext: "flac" },
  "video/mp4": { kind: "video", ext: "mp4" },
  "video/webm": { kind: "video", ext: "webm" },
  "video/quicktime": { kind: "video", ext: "mov" },
  // MKV is accepted for upload, then converted to MP4 by the pipeline (browsers cannot play it reliably).
  "video/x-matroska": { kind: "video", ext: "mkv" },
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/avif": { kind: "image", ext: "avif" },
};

/** Common non-canonical spellings browsers / OSes report. */
const MIME_ALIASES: Record<string, string> = {
  "audio/mp3": "audio/mpeg",
  "audio/mpeg3": "audio/mpeg",
  "audio/x-mpeg": "audio/mpeg",
  "audio/x-mp3": "audio/mpeg",
  "audio/m4a": "audio/x-m4a",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/x-flac": "audio/flac",
  "audio/vorbis": "audio/ogg",
  "application/ogg": "audio/ogg",
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "video/x-quicktime": "video/quicktime",
  "video/matroska": "video/x-matroska",
  "video/x-mkv": "video/x-matroska",
  "video/mkv": "video/x-matroska",
};

const EXT_TO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/x-m4a",
  m4b: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  flac: "audio/flac",
  weba: "audio/webm",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

/** Lower-case, strip parameters (`; codecs=...`) and map aliases. Returns "" when not allowed. */
export function normalizeMime(mime: string | null | undefined): string {
  if (!mime) return "";
  const base = String(mime).split(";")[0].trim().toLowerCase();
  const mapped = base in MIME_ALIASES ? MIME_ALIASES[base] : base;
  return mapped && mapped in ALLOWED_MIME ? mapped : "";
}

/** Split "a/b/Name.Final.mp3" -> { base: "Name.Final", ext: "mp3" } (ext lower-case, no dot). */
export function splitExt(name: string): { base: string; ext: string } {
  const leaf = String(name).split(/[\\/]/).pop() ?? "";
  const dot = leaf.lastIndexOf(".");
  if (dot <= 0 || dot === leaf.length - 1) return { base: leaf, ext: "" };
  return { base: leaf.slice(0, dot), ext: leaf.slice(dot + 1).toLowerCase() };
}

/** Best MIME for an upload: the browser's type when allowed, else inferred from the extension. "" = not allowed. */
export function resolveUploadMime(filename: string, browserType?: string | null): string {
  const fromType = normalizeMime(browserType);
  if (fromType) return fromType;
  const ext = splitExt(filename).ext;
  return normalizeMime(EXT_TO_MIME[ext] ?? "");
}

export function kindOfMime(mime: string): MediaKind | null {
  const m = normalizeMime(mime);
  return m ? ALLOWED_MIME[m].kind : null;
}

export function extForMime(mime: string): string | null {
  const m = normalizeMime(mime);
  return m ? ALLOWED_MIME[m].ext : null;
}

/** Accept attribute for <input type=file>. */
export function acceptAttr(accept: "audio" | "video" | "image" | "media"): string {
  const kinds: MediaKind[] = accept === "media" ? ["audio", "video"] : [accept];
  const mimes = Object.entries(ALLOWED_MIME)
    .filter(([, v]) => kinds.includes(v.kind))
    .map(([k]) => k);
  const exts = Object.entries(EXT_TO_MIME)
    .filter(([, m]) => m && kinds.includes(ALLOWED_MIME[m].kind))
    .map(([e]) => "." + e);
  return [...mimes, ...exts].join(",");
}

/**
 * URL/file-safe slug: ASCII a-z0-9 and single hyphens, max `max` chars.
 * Non-Latin text (e.g. Devanagari) that has no ASCII form is dropped; callers supply a fallback.
 */
export function slugify(s: string, max = 80): string {
  const out = String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (out.length <= max) return out;
  return out.slice(0, max).replace(/-+$/g, "");
}

const RESERVED = new Set([
  "con", "prn", "aux", "nul",
  "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
  "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
  "covers", "library", "incoming", "deleted", "tmp", "index",
]);

/** Names we never use as a managed file base name (Windows device names and our own folder names). */
export function isReservedName(base: string): boolean {
  const b = String(base).toLowerCase().replace(/\.[^.]*$/, "");
  return b === "" || b.startsWith(".") || RESERVED.has(b);
}

/**
 * Turn arbitrary user input into a safe managed base name (no extension), or "" if impossible.
 * If the input ends with an allow-listed media extension it is stripped first, so
 * "My Song.mp3" -> "my-song".
 */
export function safeBaseName(input: string, max = 100): string {
  let s = String(input ?? "").trim();
  if (s.includes("\0")) return "";
  const { base, ext } = splitExt(s);
  if (ext && ext in EXT_TO_MIME) s = base;
  const slug = slugify(s, max);
  if (!slug || isReservedName(slug)) return "";
  return slug;
}

/** "ep-01-the-title" style base name for an episode file. */
export function episodeBaseName(number: number, title: string): string {
  const n = Math.max(0, Math.floor(number));
  const nn = String(n).padStart(2, "0");
  const t = slugify(title, 80);
  return t ? `ep-${nn}-${t}` : `ep-${nn}`;
}

function tidyTitle(s: string): string {
  return s
    .replace(/[_]+/g, " ")
    .replace(/\.(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:.,#]+|[\s\-–—:.,]+$/g, "")
    .trim();
}

/**
 * Parse common episode filename shapes:
 *  "Show - 01 - Title.mp3"  -> { show: "Show", number: 1, title: "Title" }
 *  "01_title.mp3" / "01 - Title.mp3" / "01. Title.mp3" -> { number: 1, title: "title" }
 *  "Ep 3 Title.mp4" / "Episode 03 - Title" / "E03 Title" -> { number: 3, title: "Title" }
 *  "Show S01E04 Title.mp4" -> { show: "Show", number: 4, title: "Title" }
 * Anything else -> { title } (no number). Returns null only for an empty name.
 */
export function parseEpisodeFilename(
  name: string,
): { show?: string; number?: number; title: string } | null {
  const { base, ext } = splitExt(String(name ?? "").trim());
  const raw = (ext && ext in EXT_TO_MIME ? base : String(name ?? "").split(/[\\/]/).pop() ?? "").trim();
  if (!raw) return null;

  const num = (s: string) => {
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n >= 0 && n < 100000 ? n : undefined;
  };

  // "Show - 01 - Title"
  const parts = raw.split(/\s+[-–—]\s+/);
  if (parts.length >= 3) {
    for (let i = 1; i < parts.length; i++) {
      const m = /^(?:(?:ep(?:isode)?|e|#)\s*\.?\s*)?(\d{1,4})$/i.exec(parts[i].trim());
      if (m) {
        const show = tidyTitle(parts.slice(0, i).join(" - "));
        const title = tidyTitle(parts.slice(i + 1).join(" - "));
        return { ...(show ? { show } : {}), number: num(m[1]), title: title || `Episode ${num(m[1])}` };
      }
    }
  }

  // "Show S01E04 Title"
  let m = /^(.*?)[\s._-]*s\d{1,2}[\s._-]*e(\d{1,4})\b[\s._\-–—:]*(.*)$/i.exec(raw);
  if (m) {
    const show = tidyTitle(m[1]);
    const n = num(m[2]);
    const title = tidyTitle(m[3]);
    return { ...(show ? { show } : {}), number: n, title: title || `Episode ${n}` };
  }

  // "Ep 3 Title" / "Episode 03 - Title" / "E03 Title" (optionally after a show name)
  m = /^(.*?)(?:^|[\s._-])(?:ep(?:isode)?|e)[\s._#-]*(\d{1,4})\b[\s._\-–—:)\]]*(.*)$/i.exec(raw);
  if (m) {
    const show = tidyTitle(m[1]);
    const n = num(m[2]);
    const title = tidyTitle(m[3]);
    return { ...(show ? { show } : {}), number: n, title: title || `Episode ${n}` };
  }

  // "01_title" / "01 - Title" / "01. Title" / "1) Title"
  m = /^(\d{1,4})(?:[\s._\-–—:)\]]+(.*))?$/.exec(raw);
  if (m) {
    const n = num(m[1]);
    const title = tidyTitle(m[2] ?? "");
    return { number: n, title: title || `Episode ${n}` };
  }

  return { title: tidyTitle(raw) || raw };
}

/** Human-readable byte size, e.g. "4.2 MB". */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}
