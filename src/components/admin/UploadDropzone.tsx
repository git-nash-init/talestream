"use client";

/**
 * Chunked, resumable media upload (owned by the MEDIA agent).
 * - drag & drop or tap to choose; large tap target, works one-handed on a phone
 * - 4 MiB chunks sent with XHR (for byte-level progress), retried with backoff
 * - resumes after a network drop, a Retry tap, or a page reload with the same file re-chosen
 * - reads duration in the browser for audio/video
 */
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { Check, CircleAlert, CloudUpload, FileImage, FileMusic, Film, LoaderCircle, RotateCcw, X } from "lucide-react";
import type { MediaDTO } from "@/lib/db/types";
import {
  ALLOWED_MIME,
  MAX_BYTES,
  MIN_BYTES,
  acceptAttr,
  formatBytes,
  resolveUploadMime,
  type MediaKind,
} from "@/lib/filenames";

export interface UploadDropzoneProps {
  accept: "audio" | "video" | "image" | "media";
  multiple?: boolean;
  showId?: number;
  as?: "episode" | "cover";
  onUploaded(m: MediaDTO): void;
  /** optional: replaces the default heading text */
  label?: string;
  className?: string;
}

type Status = "queued" | "reading" | "uploading" | "finishing" | "done" | "error" | "cancelled";

interface Item {
  key: string;
  file: File;
  mime: string;
  kind: MediaKind;
  status: Status;
  sent: number; // bytes confirmed + in flight
  error?: string;
  retryable?: boolean;
  uploadId?: string;
  media?: MediaDTO;
}

interface Control {
  xhr?: XMLHttpRequest;
  cancelled: boolean;
}

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code = "",
  ) {
    super(message);
  }
}

const CONCURRENT_FILES = 2;
const CHUNK_RETRIES = 5;
const SESSION_EXPIRED = "Your admin session has expired. Sign in again (in another tab is fine), then tap Retry.";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function resumeKey(f: File, showId?: number, as?: string) {
  return `ts-upload:${f.name}:${f.size}:${f.lastModified}:${showId ?? ""}:${as ?? ""}`;
}
function loadResume(k: string): string | null {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
}
function saveResume(k: string, id: string | null) {
  try {
    if (id) window.localStorage.setItem(k, id);
    else window.localStorage.removeItem(k);
  } catch {
    /* storage unavailable: resuming after reload just won't work */
  }
}

function isRetryableStatus(s: number, code: string) {
  return s === 0 || s === 408 || s === 429 || (s === 409 && code === "busy") || (s >= 500 && s !== 507 && s !== 501);
}

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      credentials: "same-origin",
      redirect: "manual",
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError("Network problem. Check your connection.", 0, "network");
  }
  if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) throw new ApiError(SESSION_EXPIRED, 401, "session");
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; code?: string };
    throw new ApiError(d.error || `Server error (${res.status})`, res.status, d.code || "");
  }
  return data as T;
}

function putChunk(
  url: string,
  blob: Blob,
  ctl: Control,
  onProgress: (loaded: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    ctl.xhr = xhr;
    xhr.open("PUT", url);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      ctl.xhr = undefined;
      if (xhr.responseURL && /\/admin\/login/.test(xhr.responseURL)) {
        reject(new ApiError(SESSION_EXPIRED, 401, "session"));
        return;
      }
      let d: { error?: string; code?: string } = {};
      try {
        d = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new ApiError(d.error || `Server error (${xhr.status})`, xhr.status, d.code || ""));
    };
    xhr.onerror = () => {
      ctl.xhr = undefined;
      reject(new ApiError("Network problem. Check your connection.", 0, "network"));
    };
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => {
      ctl.xhr = undefined;
      reject(new ApiError("Cancelled", 0, "aborted"));
    };
    xhr.timeout = 5 * 60 * 1000;
    xhr.send(blob);
  });
}

function readDuration(file: File, kind: MediaKind): Promise<number | undefined> {
  if (kind === "image") return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(kind === "video" ? "video" : "audio");
    let done = false;
    const finish = (v?: number) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.removeAttribute("src");
      try {
        el.load();
      } catch {
        /* ignore */
      }
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => finish(undefined), 10_000);
    el.preload = "metadata";
    el.muted = true;
    el.onloadedmetadata = () => finish(Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration) : undefined);
    el.onerror = () => finish(undefined);
    el.src = url;
  });
}

function kindsFor(accept: UploadDropzoneProps["accept"], as?: UploadDropzoneProps["as"]): MediaKind[] {
  if (as === "cover") return ["image"];
  if (accept === "media") return ["audio", "video"];
  return [accept];
}

function describeAccept(kinds: MediaKind[]) {
  const exts = new Set<string>();
  for (const v of Object.values(ALLOWED_MIME)) if (kinds.includes(v.kind)) exts.add(v.ext.toUpperCase());
  const caps = kinds.map((k) => `${k} up to ${formatBytes(MAX_BYTES[k])}`).join(", ");
  return `${[...exts].join(", ")} · ${caps}`;
}

function KindIcon({ kind }: { kind: MediaKind }) {
  const cls = "h-5 w-5 shrink-0";
  if (kind === "image") return <FileImage className={cls} strokeWidth={1.75} aria-hidden />;
  if (kind === "video") return <Film className={cls} strokeWidth={1.75} aria-hidden />;
  return <FileMusic className={cls} strokeWidth={1.75} aria-hidden />;
}

const STATUS_TEXT: Record<Status, string> = {
  queued: "Waiting",
  reading: "Reading file",
  uploading: "Uploading",
  finishing: "Checking file",
  done: "Uploaded",
  error: "Failed",
  cancelled: "Cancelled",
};

export function UploadDropzone({
  accept,
  multiple = false,
  showId,
  as,
  onUploaded,
  label,
  className = "",
}: UploadDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  const controls = useRef(new Map<string, Control>());
  const active = useRef(0);
  const onUploadedRef = useRef(onUploaded);
  const [drag, setDrag] = useState(false);
  const [notice, setNotice] = useState("");
  const dragDepth = useRef(0);

  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  const kinds = kindsFor(accept, as);

  const commit = useCallback((fn: (list: Item[]) => Item[]) => {
    itemsRef.current = fn(itemsRef.current);
    setItems(itemsRef.current);
  }, []);
  const patch = useCallback(
    (key: string, p: Partial<Item>) => commit((list) => list.map((it) => (it.key === key ? { ...it, ...p } : it))),
    [commit],
  );

  const run = useCallback(
    async (item: Item) => {
      const ctl: Control = { cancelled: false };
      controls.current.set(item.key, ctl);
      const { file } = item;
      const rk = resumeKey(file, showId, as);
      try {
        patch(item.key, { status: "reading", error: undefined, retryable: undefined });
        const durationSec = await readDuration(file, item.kind);
        if (ctl.cancelled) return;
        patch(item.key, { status: "uploading" });

        let uploadId = item.uploadId ?? loadResume(rk) ?? undefined;
        let chunkSize = 0;
        let total = 0;
        let received = new Set<number>();
        for (let attempt = 0; attempt < 2; attempt++) {
          if (uploadId) {
            try {
              const st = await api<{ chunkSize: number; totalChunks: number; received: number[]; size: number }>(
                `/api/admin/upload/status?uploadId=${encodeURIComponent(uploadId)}`,
                { method: "GET" },
              );
              if (st.size !== file.size) throw new ApiError("stale", 404, "no_upload");
              chunkSize = st.chunkSize;
              total = st.totalChunks;
              received = new Set(st.received);
              break;
            } catch (e) {
              if (e instanceof ApiError && (e.status === 404 || e.status === 403)) {
                uploadId = undefined;
                saveResume(rk, null);
              } else throw e;
            }
          }
          const init = await api<{ uploadId: string; chunkSize: number; totalChunks: number }>("/api/admin/upload/init", {
            method: "POST",
            body: JSON.stringify({ filename: file.name, size: file.size, mime: item.mime }),
          });
          uploadId = init.uploadId;
          chunkSize = init.chunkSize;
          total = init.totalChunks;
          received = new Set();
          saveResume(rk, uploadId);
          break;
        }
        if (!uploadId) throw new ApiError("Could not start the upload", 500);
        patch(item.key, { uploadId });

        const sizeOf = (i: number) => Math.min(chunkSize, file.size - i * chunkSize);
        let confirmed = 0;
        for (const i of received) confirmed += sizeOf(i);
        patch(item.key, { sent: confirmed });

        for (let i = 0; i < total; i++) {
          if (received.has(i)) continue;
          const blob = file.slice(i * chunkSize, i * chunkSize + sizeOf(i));
          const url = `/api/admin/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${i}`;
          for (let attempt = 0; ; attempt++) {
            if (ctl.cancelled) return;
            try {
              await putChunk(url, blob, ctl, (loaded) => patch(item.key, { sent: confirmed + Math.min(loaded, blob.size) }));
              break;
            } catch (e) {
              if (ctl.cancelled) return;
              const err = e instanceof ApiError ? e : new ApiError("Upload failed", 0);
              if (attempt >= CHUNK_RETRIES || !isRetryableStatus(err.status, err.code)) throw err;
              patch(item.key, { sent: confirmed });
              if (typeof navigator !== "undefined" && navigator.onLine === false) {
                await new Promise<void>((r) => window.addEventListener("online", () => r(), { once: true }));
              } else {
                await sleep(Math.min(15_000, 1000 * 2 ** attempt));
              }
            }
          }
          confirmed += blob.size;
          received.add(i);
          patch(item.key, { sent: confirmed });
        }

        if (ctl.cancelled) return;
        patch(item.key, { status: "finishing", sent: file.size });
        const media = await api<MediaDTO>("/api/admin/upload/complete", {
          method: "POST",
          body: JSON.stringify({
            uploadId,
            durationSec,
            ...(showId ? { showId } : {}),
            ...(as ? { as } : {}),
          }),
        });
        saveResume(rk, null);
        patch(item.key, { status: "done", media, uploadId: undefined });
        setNotice(`${file.name} uploaded`);
        try {
          onUploadedRef.current(media);
        } catch (e) {
          console.error(e);
        }
      } catch (e) {
        if (ctl.cancelled) return;
        const err = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : "Upload failed", 0);
        const fatal = ["bad_magic", "bad_type", "too_large", "bad_size", "bad_kind", "no_show"].includes(err.code);
        if (err.code === "no_upload" || fatal) {
          saveResume(rk, null);
          patch(item.key, { uploadId: undefined });
        }
        patch(item.key, { status: "error", error: err.message, retryable: !fatal });
        setNotice(`${file.name} failed: ${err.message}`);
      } finally {
        controls.current.delete(item.key);
      }
    },
    [as, patch, showId],
  );

  const pump = useCallback(() => {
    while (active.current < CONCURRENT_FILES) {
      const next = itemsRef.current.find((it) => it.status === "queued" && !controls.current.has(it.key));
      if (!next) return;
      active.current++;
      // mark immediately so the loop does not pick it again
      patch(next.key, { status: "reading" });
      void run(next).finally(() => {
        active.current--;
        pump();
      });
    }
  }, [patch, run]);

  const addFiles = useCallback(
    (list: FileList | File[]) => {
      const files = Array.from(list);
      if (files.length === 0) return;
      const picked = multiple ? files : files.slice(0, 1);
      const fresh: Item[] = picked.map((file) => {
        const mime = resolveUploadMime(file.name, file.type);
        const kind = mime ? ALLOWED_MIME[mime].kind : null;
        const key = `${file.name}:${file.size}:${file.lastModified}:${Math.random().toString(36).slice(2, 8)}`;
        let error: string | undefined;
        if (!mime || !kind) error = "This file type is not supported.";
        else if (!kinds.includes(kind)) error = `Expected ${kinds.join(" or ")}, got ${kind}.`;
        else if (file.size < MIN_BYTES) error = "The file is empty.";
        else if (file.size > MAX_BYTES[kind]) error = `Too large: ${kind} files can be at most ${formatBytes(MAX_BYTES[kind])}.`;
        return {
          key,
          file,
          mime,
          kind: kind ?? "audio",
          status: error ? "error" : "queued",
          sent: 0,
          error,
          retryable: false,
        };
      });
      commit((cur) => {
        // single mode: a new pick replaces whatever is not running
        const keep = multiple ? cur : cur.filter((it) => controls.current.has(it.key));
        return [...keep, ...fresh];
      });
      if (files.length > picked.length) setNotice("Only one file can be uploaded here; the first one was used.");
      pump();
    },
    [commit, kinds, multiple, pump],
  );

  const cancel = useCallback(
    (key: string) => {
      const it = itemsRef.current.find((x) => x.key === key);
      if (!it) return;
      const ctl = controls.current.get(key);
      if (ctl) {
        ctl.cancelled = true;
        ctl.xhr?.abort();
      }
      if (it.uploadId) {
        void api("/api/admin/upload/cancel", { method: "POST", body: JSON.stringify({ uploadId: it.uploadId }) }).catch(() => {});
      }
      saveResume(resumeKey(it.file, showId, as), null);
      patch(key, { status: "cancelled", uploadId: undefined, sent: 0 });
    },
    [as, patch, showId],
  );

  const retry = useCallback(
    (key: string) => {
      patch(key, { status: "queued", error: undefined });
      pump();
    },
    [patch, pump],
  );

  const remove = useCallback((key: string) => commit((list) => list.filter((it) => it.key !== key)), [commit]);

  // Warn before leaving mid-upload; abort XHRs on unmount (server keeps chunks for resuming).
  const busy = items.some((it) => it.status === "reading" || it.status === "uploading" || it.status === "finishing");
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);
  useEffect(() => {
    const map = controls.current;
    return () => {
      for (const c of map.values()) {
        c.cancelled = true;
        c.xhr?.abort();
      }
    };
  }, []);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDrag(false);
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  };
  const openPicker = () => inputRef.current?.click();
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  };

  const doneCount = items.filter((i) => i.status === "done").length;
  const heading =
    label ?? (as === "cover" ? "Cover image" : kinds.includes("image") ? "Image" : multiple ? "Episode files" : "Media file");

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div
        role="button"
        tabIndex={0}
        aria-describedby={`${inputId}-hint`}
        onClick={openPicker}
        onKeyDown={onKey}
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepth.current++;
          setDrag(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDrag(false);
        }}
        onDrop={onDrop}
        data-drag={drag || undefined}
        className="glass glass-sheen group flex min-h-40 cursor-pointer select-none items-center gap-4 overflow-hidden px-6 py-7 text-left transition-transform duration-200 [transition-timing-function:var(--ease)] active:scale-[0.99] sm:min-h-44 sm:px-8"
      >
        {/* dashed inner frame carries the drop state (utilities cannot override the unlayered .glass border) */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-2 rounded-[calc(var(--r-lg)-6px)] border border-dashed border-border transition-[border-color,background-color] duration-200 [transition-timing-function:var(--ease)] group-hover:border-[var(--muted)] group-data-[drag]:border-accent group-data-[drag]:bg-[rgb(var(--tint-a)/0.08)]"
        />
        <span className="glass-pill relative flex h-14 w-14 shrink-0 items-center justify-center text-accent transition-transform duration-300 [transition-timing-function:var(--ease)] group-data-[drag]:-translate-y-1">
          <CloudUpload className="h-6 w-6" strokeWidth={1.75} aria-hidden />
        </span>
        <span className="relative flex min-w-0 flex-col gap-1">
          <span className="font-display text-lg leading-tight text-fg sm:text-xl">
            {drag ? "Drop to upload" : heading}
          </span>
          <span className="text-[15px] text-fg">
            <span className="[@media(hover:hover)]:hidden">Tap to choose {multiple ? "files" : "a file"}</span>
            <span className="hidden [@media(hover:hover)]:inline">
              Drag {multiple ? "files" : "a file"} here, or <span className="text-accent underline underline-offset-4">browse</span>
            </span>
          </span>
          <span id={`${inputId}-hint`} className="text-[13px] leading-snug text-muted">
            {describeAccept(kinds)}
          </span>
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          tabIndex={-1}
          accept={as === "cover" ? acceptAttr("image") : acceptAttr(accept)}
          multiple={multiple}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            if (e.currentTarget.files) addFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <div className="flex flex-col gap-2">
          {items.length > 1 && (
            <p className="px-1 text-[13px] tabular-nums text-muted">
              {doneCount} of {items.length} uploaded
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {items.map((it) => {
              const pct = it.file.size ? Math.min(100, Math.round((it.sent / it.file.size) * 100)) : 0;
              const running = it.status === "reading" || it.status === "uploading" || it.status === "finishing";
              return (
                <li key={it.key} className="flex flex-col gap-2 rounded-[var(--r-md)] border border-border bg-surface px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className={it.status === "error" ? "text-accent" : "text-muted"}>
                      {it.status === "error" ? (
                        <CircleAlert className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                      ) : it.status === "done" ? (
                        <Check className="h-5 w-5 text-fg" strokeWidth={1.75} aria-hidden />
                      ) : running ? (
                        <LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" strokeWidth={1.75} aria-hidden />
                      ) : (
                        <KindIcon kind={it.kind} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-fg" title={it.file.name}>
                        {it.file.name}
                      </p>
                      <p className="text-[13px] tabular-nums text-muted">
                        {it.status === "uploading"
                          ? `${formatBytes(it.sent)} of ${formatBytes(it.file.size)} · ${pct}%`
                          : it.status === "done" && it.media
                            ? `${formatBytes(it.file.size)} · saved as ${it.media.storedName}`
                            : `${formatBytes(it.file.size)} · ${STATUS_TEXT[it.status]}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {(it.status === "error" || it.status === "cancelled") && it.retryable !== false && (
                        <button
                          type="button"
                          onClick={() => retry(it.key)}
                          className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-border px-3 text-[14px] font-medium text-fg transition-colors [@media(hover:hover)]:hover:border-[var(--muted)]"
                          aria-label={`Retry ${it.file.name}`}
                        >
                          <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                          <span>Retry</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (running || it.status === "queued" ? cancel(it.key) : remove(it.key))}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors [@media(hover:hover)]:hover:text-fg"
                        aria-label={running || it.status === "queued" ? `Cancel ${it.file.name}` : `Remove ${it.file.name} from the list`}
                      >
                        <X className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                      </button>
                    </div>
                  </div>
                  {(running || it.status === "queued") && (
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-surface"
                      role="progressbar"
                      aria-label={`${it.file.name} upload progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                    >
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-300 [transition-timing-function:var(--ease)]"
                        style={{ width: `${it.status === "finishing" ? 100 : pct}%` }}
                      />
                    </div>
                  )}
                  {it.status === "error" && it.error && (
                    <p className="text-[13px] leading-snug text-accent" role="alert">
                      {it.error}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}

export default UploadDropzone;
