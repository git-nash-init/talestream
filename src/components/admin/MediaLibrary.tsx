"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Info, Library, LoaderCircle, Pencil, SearchX, Trash2, Upload, X } from "lucide-react";
import type { MediaDTO } from "@/lib/db/types";
import Uploader from "./Uploader";
import SearchFilterBar from "./SearchFilterBar";
import { EmptyState, MediaThumb } from "./ui";
import { useConfirm, useToast } from "./AdminProviders";
import { formatBytes, formatDate, formatDuration } from "./format";
import { deleteMediaAction, renameMediaAction } from "@/app/admin/actions";
import { LIMITS, PREPARE_EXPLAINER, isBusy, type ProcessingStatus } from "./types";
import { ProcessingBadge, ReprocessButton, requestReprocess, useMediaStatus, useStatusAnnouncer } from "./processing";

/** A library row plus the video-pipeline fields (declared locally so this file also compiles before MediaDTO has them). */
type LibMedia = MediaDTO & {
  processingStatus?: ProcessingStatus;
  processingError?: string | null;
  derivedFromId?: number | null;
};

interface Proc {
  status: ProcessingStatus;
  error: string | null;
  durationSec: number | null;
}

function splitName(name: string): { base: string; ext: string } {
  const i = name.lastIndexOf(".");
  return i > 0 && name.length - i <= 6 ? { base: name.slice(0, i), ext: name.slice(i) } : { base: name, ext: "" };
}

export default function MediaLibrary({
  items: rawItems,
  total,
  filtered,
  openUpload,
  parentNames = {},
}: {
  items: MediaDTO[];
  total: number;
  filtered: boolean;
  openUpload: boolean;
  /** names of videos whose audio-only copies are listed here without the video itself (other page / filtered out) */
  parentNames?: Record<number, string>;
}) {
  const router = useRouter();
  const toast = useToast();
  const items = rawItems as LibMedia[];
  const [uploadOpen, setUploadOpen] = useState(openUpload || (total === 0 && !filtered));
  const [uploadKind, setUploadKind] = useState<"media" | "image">("media");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onUploaded = (m: MediaDTO) => {
    toast.success(`Uploaded ${m.storedName}`);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => router.refresh(), 500);
  };

  /* ---------- group each audio-only copy under its video ---------- */
  const present = new Set(items.map((m) => m.id));
  const childrenOf = new Map<number, LibMedia[]>();
  const roots: LibMedia[] = [];
  for (const m of items) {
    const p = m.derivedFromId;
    if (p != null && present.has(p)) {
      const list = childrenOf.get(p) ?? [];
      list.push(m);
      childrenOf.set(p, list);
    } else roots.push(m);
  }
  const nameOf = new Map<number, string>(items.map((m) => [m.id, m.storedName]));
  const parentLabel = (m: LibMedia): string | null =>
    m.derivedFromId == null ? null : (nameOf.get(m.derivedFromId) ?? parentNames[m.derivedFromId] ?? null);

  /* ---------- live status while anything is queued or processing ---------- */
  const videoRows = items.filter((m) => m.kind === "video");
  const { fresh, patch } = useMediaStatus(
    videoRows.map((m) => ({ id: m.id, status: m.processingStatus ?? "none" })),
    rawItems,
  );
  const procOf = (m: LibMedia): Proc | null => {
    if (m.kind !== "video") return null;
    const f = fresh[m.id];
    return f
      ? { status: f.processingStatus, error: f.processingError, durationSec: f.durationSec }
      : { status: m.processingStatus ?? "none", error: m.processingError ?? null, durationSec: null };
  };
  const announcement = useStatusAnnouncer(
    Object.fromEntries(videoRows.map((m) => [m.id, { status: procOf(m)?.status ?? "none", label: m.storedName }])),
  );
  const busyCount = videoRows.filter((m) => isBusy(procOf(m)?.status)).length;

  // When a video finishes, reload the list once so its new audio-only copy appears under it.
  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    let need = false;
    for (const m of videoRows) {
      const f = fresh[m.id];
      if (f && isBusy(m.processingStatus) && (f.processingStatus === "ready" || f.processingStatus === "failed")) {
        const k = `${m.id}:${f.processingStatus}`;
        if (!refreshed.current.has(k)) {
          refreshed.current.add(k);
          need = true;
        }
      }
    }
    if (need) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  const [reprocessing, setReprocessing] = useState<ReadonlySet<number>>(new Set());
  const reprocess = async (m: LibMedia) => {
    if (reprocessing.has(m.id)) return;
    setReprocessing((s) => new Set(s).add(m.id));
    const err = await requestReprocess(m.id);
    setReprocessing((s) => {
      const n = new Set(s);
      n.delete(m.id);
      return n;
    });
    if (err) {
      toast.error(err);
      return;
    }
    for (const k of [...refreshed.current]) if (k.startsWith(`${m.id}:`)) refreshed.current.delete(k);
    patch({ id: m.id, processingStatus: "queued", processingError: null, audioMediaId: null, durationSec: procOf(m)?.durationSec ?? null });
    toast.success("Processing started again. This list updates by itself.");
  };

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <SearchFilterBar
            placeholder="Search files by name"
            filters={[
              {
                param: "kind",
                label: "Filter by type",
                options: [
                  { value: "", label: "All" },
                  { value: "audio", label: "Audio" },
                  { value: "video", label: "Video" },
                  { value: "image", label: "Images" },
                ],
              },
            ]}
          />
        </div>
        <button type="button" className="btn btn-primary shrink-0" aria-expanded={uploadOpen} aria-controls="media-upload" onClick={() => setUploadOpen((v) => !v)}>
          <Upload size={18} aria-hidden /> {uploadOpen ? "Hide upload" : "Upload files"}
        </button>
      </div>

      {uploadOpen && (
        <section id="media-upload" aria-label="Upload files" className="adm-in glass mb-5 p-4 md:p-5">
          <div className="adm-seg mb-3" role="group" aria-label="What are you uploading?">
            <button type="button" aria-pressed={uploadKind === "media"} onClick={() => setUploadKind("media")}>
              Audio or video
            </button>
            <button type="button" aria-pressed={uploadKind === "image"} onClick={() => setUploadKind("image")}>
              Images
            </button>
          </div>
          <Uploader key={uploadKind} accept={uploadKind} multiple onUploaded={onUploaded} />
          {uploadKind === "media" && <p className="adm-hint mt-2">Videos up to 10 GB; processing starts automatically.</p>}
          <p className="adm-hint">Uploaded files land here first. Attach them to an episode or a cover from the show&apos;s page.</p>
        </section>
      )}

      <p role="status" className="sr-only">
        {announcement}
      </p>
      {videoRows.length > 0 && (
        <div className="mb-3 space-y-1.5 text-sm text-muted">
          <p className="flex items-start gap-2">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span className="max-w-[70ch]">{PREPARE_EXPLAINER}</span>
          </p>
          {busyCount > 0 && (
            <p className="pl-6 text-fg">
              {busyCount === 1 ? "1 video is being prepared." : `${busyCount} videos are being prepared.`} This list updates by itself.
            </p>
          )}
        </div>
      )}

      <div className="glass overflow-hidden">
        {items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={<SearchX size={22} aria-hidden />}
              title="No files match"
              body="Try a different name or type."
              action={
                <Link href="/admin/media" className="btn btn-ghost">
                  Clear filters
                </Link>
              }
            />
          ) : (
            <EmptyState icon={<Library size={22} aria-hidden />} title="No files yet" body="Upload audio, video or cover images above. They will be listed here with their size and where they are used." />
          )
        ) : (
          <>
            <div className="hidden border-b border-border px-4 py-2.5 text-[0.8125rem] font-semibold text-muted md:grid md:grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,13rem)_auto] md:gap-4" aria-hidden>
              <span>File</span>
              <span>Size</span>
              <span>Used by</span>
              <span className="w-[8.25rem]" />
            </div>
            <ul className="adm-list">
              {roots.map((m) => {
                const kids = childrenOf.get(m.id) ?? [];
                return (
                  <li key={m.id}>
                    <MediaRow
                      m={m}
                      proc={procOf(m)}
                      parentName={parentLabel(m)}
                      hasKids={kids.length > 0}
                      reprocessing={reprocessing.has(m.id)}
                      onReprocess={() => void reprocess(m)}
                    />
                    {kids.length > 0 && (
                      <ul className="ml-5 mb-2 border-l-2 border-border md:ml-[3.75rem]" aria-label={`Files made from ${m.storedName}`}>
                        {kids.map((k) => (
                          <li key={k.id} className="border-t border-border first:border-t-0">
                            <MediaRow m={k} proc={null} parentName={m.storedName} hasKids={false} reprocessing={false} onReprocess={() => {}} nested />
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      <p className="mt-3 text-[0.8125rem] tabular-nums text-muted" aria-live="polite">
        {total.toLocaleString("en-IN")} {total === 1 ? "file" : "files"}
      </p>
    </>
  );
}

function MediaRow({
  m,
  proc,
  parentName,
  hasKids,
  reprocessing,
  onReprocess,
  nested = false,
}: {
  m: LibMedia;
  proc: Proc | null;
  /** for an audio-only copy: the name of the video it was made from (null if unknown) */
  parentName: string | null;
  hasKids: boolean;
  reprocessing: boolean;
  onReprocess: () => void;
  nested?: boolean;
}) {
  const toast = useToast();
  const derived = m.derivedFromId != null;
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const { base, ext } = splitName(m.storedName);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(base);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const save = () => {
    const next = draft.replace(/\s+/g, " ").trim();
    if (!next || next === base) {
      setEditing(false);
      setDraft(base);
      return;
    }
    start(async () => {
      const res = await renameMediaAction(m.id, next);
      if (res.ok) {
        toast.success(res.message ?? "File renamed.");
        setEditing(false);
      } else toast.error(res.error);
    });
  };

  const remove = async () => {
    const used = m.usedBy ?? [];
    let body = used.length
      ? `It is used by ${used
          .slice(0, 3)
          .map((u) => (u.type === "cover" ? `the cover of ${u.showTitle}` : `${u.showTitle}, episode ${u.episodeNumber}`))
          .join("; ")}${used.length > 3 ? ` and ${used.length - 3} more` : ""}. Those will lose this file, and viewers will no longer be able to play it. This cannot be undone.`
      : "This permanently removes the file from the server. This cannot be undone.";
    if (hasKids) body += " Its audio-only copy is removed with it.";
    if (derived) body = "This is an audio-only copy made from the video. Viewers always watch the video itself, so playback is not affected. This cannot be undone.";
    const title = derived ? `Delete ${displayName}?` : `Delete “${m.storedName}”?`;
    const ok = await confirm({ title, body, confirmLabel: "Delete file", danger: true });
    if (!ok) return;
    start(async () => {
      const res = await deleteMediaAction(m.id);
      if (res.ok) toast.success(res.message ?? "File deleted.");
      else toast.error(res.error);
    });
  };

  const used = m.usedBy ?? [];
  const displayName = derived ? `Audio of ${parentName ?? "a video"}` : m.storedName;
  const dur = m.durationSec || proc?.durationSec || null;

  return (
    <div className={`px-3 py-3 md:px-4 ${pending ? "opacity-60" : ""}`}>
      <div className="flex flex-col gap-2 md:grid md:grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,13rem)_auto] md:items-center md:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <MediaThumb kind={m.kind} src={m.kind === "image" ? `/api/media/${m.id}` : null} className={nested ? "h-11 w-11" : "h-14 w-14"} />
          <div className="min-w-0 flex-1">
            {editing ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                <input
                  ref={inputRef}
                  value={draft}
                  maxLength={LIMITS.mediaName}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setEditing(false);
                      setDraft(base);
                    }
                  }}
                  aria-label="New file name"
                  className="glass-input adm-input min-w-0"
                />
                <span className="shrink-0 text-sm text-muted">{ext}</span>
                <button type="submit" className="icon-btn text-accent" aria-label="Save name" disabled={pending}>
                  {pending ? <LoaderCircle size={18} className="adm-spin" aria-hidden /> : <Check size={20} aria-hidden />}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Cancel renaming"
                  onClick={() => {
                    setEditing(false);
                    setDraft(base);
                  }}
                >
                  <X size={20} aria-hidden />
                </button>
              </form>
            ) : (
              <>
                <p className="truncate font-semibold" title={derived ? `${displayName} (${m.storedName})` : m.storedName}>
                  {displayName}
                </p>
                <p className="truncate text-[0.8125rem] text-muted">
                  {derived
                    ? `Audio-only copy · ${m.storedName}`
                    : `${m.kind === "audio" ? "Audio" : m.kind === "video" ? "Video" : "Image"} · added ${formatDate(m.createdAt)}${
                        m.originalName !== m.storedName ? ` · from “${m.originalName}”` : ""
                      }`}
                </p>
                {proc && proc.status !== "none" && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <ProcessingBadge status={proc.status} error={proc.error} />
                    {proc.status === "failed" && <ReprocessButton busy={reprocessing} onClick={onReprocess} label={`Reprocess ${m.storedName}`} />}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <p className="text-sm tabular-nums">
          {formatBytes(m.sizeBytes)}
          {dur ? <span className="block text-[0.8125rem] text-muted">{formatDuration(dur)}</span> : null}
        </p>

        <div className="min-w-0 text-sm">
          {derived ? (
            <span className="text-muted">Not played on the site</span>
          ) : used.length === 0 ? (
            <span className="text-muted">Not used yet</span>
          ) : (
            <ul className="space-y-0.5">
              {used.slice(0, 2).map((u, i) => (
                <li key={`${u.type}-${u.showId}-${u.episodeNumber ?? "c"}-${i}`} className="truncate">
                  <Link href={`/admin/shows/${u.showId}`} className="hover:underline">
                    {u.type === "cover" ? "Cover of " : ""}
                    {u.showTitle}
                    {u.type === "episode" ? `, ep ${u.episodeNumber}` : ""}
                  </Link>
                </li>
              ))}
              {used.length > 2 && <li className="text-[0.8125rem] text-muted">+{used.length - 2} more</li>}
            </ul>
          )}
        </div>

        {!editing && (
          <div className="flex items-center md:w-[8.25rem] md:justify-end">
            <a href={`/api/media/${m.id}`} target="_blank" rel="noreferrer" className="icon-btn text-muted hover:text-fg" aria-label={`Open ${displayName}`}>
              <ExternalLink size={18} aria-hidden />
            </a>
            {!derived && (
              <button type="button" className="icon-btn text-muted hover:text-fg" aria-label={`Rename ${m.storedName}`} onClick={() => {
                  setDraft(base);
                  setEditing(true);
                }}>
                <Pencil size={18} aria-hidden />
              </button>
            )}
            <button type="button" className="icon-btn text-muted hover:text-accent" aria-label={`Delete ${displayName}`} onClick={() => void remove()} disabled={pending}>
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
