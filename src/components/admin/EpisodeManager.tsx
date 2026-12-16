"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileAudio, FileVideo, GripVertical, Info, ListMusic, Paperclip, Plus, Trash2, TriangleAlert, Unlink } from "lucide-react";
import Uploader from "./Uploader";
import MediaPicker from "./MediaPicker";
import PublishSwitch from "./PublishSwitch";
import { useConfirm, useToast } from "./AdminProviders";
import { EmptyState } from "./ui";
import { formatBytes, formatDuration } from "./format";
import {
  addEmptyEpisodeAction,
  addEpisodeFromMediaAction,
  attachEpisodeMediaAction,
  deleteEpisodeAction,
  detachEpisodeMediaAction,
  reorderEpisodesAction,
  updateEpisodeAction,
} from "@/app/admin/actions";
import { LIMITS, PREPARE_EXPLAINER, isBusy, type AdminEpisode, type ProcessingStatus } from "./types";
import {
  AudioReadyTick,
  ProcessingBadge,
  ReprocessButton,
  requestReprocess,
  useMediaStatus,
  useStatusAnnouncer,
} from "./processing";
import type { MediaDTO } from "@/lib/db/types";

/** What the row shows for a video: the server's view, overridden by anything fresher the poller found. */
export interface EpisodeProc {
  status: ProcessingStatus;
  error: string | null;
  audioMediaId: number | null;
  durationSec: number | null;
}

function move<T>(arr: T[], from: number, to: number): T[] {
  const next = arr.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

export default function EpisodeManager({ showId, episodes }: { showId: number; episodes: AdminEpisode[] }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState<AdminEpisode[]>(episodes);
  const [seen, setSeen] = useState(episodes);
  const [adding, setAdding] = useState(0);
  const [attachFor, setAttachFor] = useState<AdminEpisode | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const batch = useRef({ ok: 0, fail: 0, last: "" });

  // follow the server list after every refresh
  if (episodes !== seen) {
    setSeen(episodes);
    setItems(episodes);
  }

  /* ---------- video preparation status (live while anything is queued or processing) ---------- */
  const videos = items.filter((e) => e.mediaId != null && e.mediaKind === "video");
  const { fresh, patch } = useMediaStatus(
    videos.map((e) => ({ id: e.mediaId as number, status: e.processing ?? "none" })),
    episodes,
  );
  const procOf = (ep: AdminEpisode): EpisodeProc | null => {
    if (ep.mediaId == null || ep.mediaKind !== "video") return null;
    const f = fresh[ep.mediaId];
    return f
      ? { status: f.processingStatus, error: f.processingError, audioMediaId: f.audioMediaId, durationSec: f.durationSec }
      : { status: ep.processing ?? "none", error: ep.processingError ?? null, audioMediaId: ep.audioMediaId ?? null, durationSec: null };
  };
  const procs = new Map<number, EpisodeProc>();
  for (const e of videos) {
    const p = procOf(e);
    if (p) procs.set(e.id, p);
  }
  const busyVideos = new Set(videos.filter((e) => isBusy(procs.get(e.id)?.status)).map((e) => e.mediaId)).size;
  const failedVideos = new Set(videos.filter((e) => procs.get(e.id)?.status === "failed").map((e) => e.mediaId)).size;
  const announcement = useStatusAnnouncer(
    Object.fromEntries(videos.map((e) => [e.id, { status: procs.get(e.id)?.status ?? "none", label: `Episode ${e.number}` }])),
  );

  const [reprocessing, setReprocessing] = useState<ReadonlySet<number>>(new Set());
  const reprocess = async (ep: AdminEpisode) => {
    const mediaId = ep.mediaId;
    if (mediaId == null || reprocessing.has(mediaId)) return;
    setReprocessing((s) => new Set(s).add(mediaId));
    const err = await requestReprocess(mediaId);
    setReprocessing((s) => {
      const n = new Set(s);
      n.delete(mediaId);
      return n;
    });
    if (err) {
      toast.error(err);
      return;
    }
    const cur = procs.get(ep.id);
    patch({ id: mediaId, processingStatus: "queued", processingError: null, audioMediaId: cur?.audioMediaId ?? null, durationSec: cur?.durationSec ?? null });
    toast.success("Processing started again. This list updates by itself.");
  };

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const rowEls = useRef(new Map<number, HTMLLIElement>());
  const handleEls = useRef(new Map<number, HTMLButtonElement>());
  const focusAfter = useRef<number | null>(null);

  useEffect(() => {
    if (focusAfter.current != null) {
      handleEls.current.get(focusAfter.current)?.focus();
      focusAfter.current = null;
    }
  });

  /* ---------- saving an order ---------- */
  const saveOrder = useCallback(
    async (next: AdminEpisode[], previous: AdminEpisode[]) => {
      try {
        const res = await reorderEpisodesAction(showId, next.map((e) => e.id));
        if (res.ok) toast.success(res.message ?? "New order saved.");
        else {
          setItems(previous);
          toast.error(res.error);
        }
      } catch {
        setItems(previous);
        toast.error("Could not reach the server. The order was not saved.");
      }
    },
    [showId, toast],
  );

  const moveBy = (index: number, dir: -1 | 1) => {
    const to = index + dir;
    if (to < 0 || to >= items.length) return;
    const previous = items;
    const next = move(items, index, to);
    setItems(next);
    focusAfter.current = items[index].id;
    void saveOrder(next, previous);
  };

  /* ---------- drag and drop (pointer events: mouse, touch and pen) ---------- */
  const startDrag = (e: React.PointerEvent, id: number) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const startItems = itemsRef.current;
    let lastY = e.clientY;
    let raf = 0;
    let lastSwap = 0;
    const row = rowEls.current.get(id);
    const scroller = row?.closest<HTMLElement>(".adm-scroll") ?? null;
    setDragId(id);

    const swapIfNeeded = () => {
      // row positions are only valid after React has re-rendered the previous swap
      if (performance.now() - lastSwap < 50) return;
      const list = itemsRef.current;
      const idx = list.findIndex((x) => x.id === id);
      if (idx < 0) return;
      const mid = (i: number) => {
        const r = rowEls.current.get(list[i].id)?.getBoundingClientRect();
        return r ? r.top + r.height / 2 : null;
      };
      if (idx < list.length - 1) {
        const m = mid(idx + 1);
        if (m !== null && lastY > m) {
          const next = move(list, idx, idx + 1);
          itemsRef.current = next;
          lastSwap = performance.now();
          setItems(next);
          return;
        }
      }
      if (idx > 0) {
        const m = mid(idx - 1);
        if (m !== null && lastY < m) {
          const next = move(list, idx, idx - 1);
          itemsRef.current = next;
          lastSwap = performance.now();
          setItems(next);
        }
      }
    };

    const loop = () => {
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        const edge = 72;
        let dy = 0;
        if (lastY < r.top + edge) dy = -Math.ceil((r.top + edge - lastY) / 6);
        else if (lastY > r.bottom - edge) dy = Math.ceil((lastY - (r.bottom - edge)) / 6);
        if (dy) {
          scroller.scrollBy(0, Math.max(-24, Math.min(24, dy)));
          swapIfNeeded();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onMove = (ev: PointerEvent) => {
      lastY = ev.clientY;
      swapIfNeeded();
    };
    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
      setDragId(null);
      const end = itemsRef.current;
      const changed = end.some((x, i) => x.id !== startItems[i]?.id);
      if (!commit || !changed) {
        if (changed) {
          itemsRef.current = startItems;
          setItems(startItems);
        }
        return;
      }
      void saveOrder(end, startItems);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") finish(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
  };

  /* ---------- adding episodes ---------- */
  const onUploaded = async (m: MediaDTO) => {
    setAdding((n) => n + 1);
    try {
      const res = await addEpisodeFromMediaAction(showId, m.id);
      if (res.ok) {
        batch.current.ok += 1;
        batch.current.last = res.message ?? "";
      } else {
        batch.current.fail += 1;
        toast.error(`${m.originalName}: ${res.error}`);
      }
    } catch {
      batch.current.fail += 1;
      toast.error(`${m.originalName}: could not reach the server.`);
    } finally {
      setAdding((n) => {
        const left = n - 1;
        if (left === 0) {
          const b = batch.current;
          if (b.ok === 1) toast.success(b.last || "Episode added.");
          else if (b.ok > 1) toast.success(`${b.ok} episodes added.`);
          batch.current = { ok: 0, fail: 0, last: "" };
        }
        return left;
      });
    }
  };

  const addEmpty = async () => {
    const res = await addEmptyEpisodeAction(showId);
    if (res.ok) toast.success(res.message ?? "Episode added.");
    else toast.error(res.error);
  };

  /* ---------- per-row actions ---------- */
  const attach = async (m: { id: number }) => {
    if (!attachFor) return;
    const res = await attachEpisodeMediaAction(attachFor.id, m.id);
    if (res.ok) {
      toast.success(res.message ?? "File attached.");
      setAttachFor(null);
    } else toast.error(res.error);
  };

  const detach = async (ep: AdminEpisode) => {
    const ok = await confirm({
      title: `Detach the file from episode ${ep.number}?`,
      body: "The episode stays, but nothing will play until you attach another file. The file itself stays in your Media library.",
      confirmLabel: "Detach file",
    });
    if (!ok) return;
    const res = await detachEpisodeMediaAction(ep.id);
    if (res.ok) toast.success(res.message ?? "File detached.");
    else toast.error(res.error);
  };

  const remove = async (ep: AdminEpisode) => {
    const ok = await confirm({
      title: `Delete episode ${ep.number}, “${ep.title}”?`,
      body: "Episodes after it move up one number. The uploaded file stays in your Media library.",
      confirmLabel: "Delete episode",
      danger: true,
    });
    if (!ok) return;
    const res = await deleteEpisodeAction(ep.id);
    if (res.ok) toast.success(res.message ?? "Episode deleted.");
    else toast.error(res.error);
  };

  const noFile = items.filter((e) => !e.mediaId).length;

  return (
    <section aria-labelledby="episodes-title" className="mt-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="episodes-title" className="font-display text-[clamp(1.25rem,2.4vw,1.75rem)] leading-tight">
            Episodes <span className="tabular-nums text-muted">({items.length})</span>
          </h2>
          <p className="mt-1 max-w-[62ch] text-[0.9375rem] text-muted">
            Drop several files at once. Names like “Show - 01 - Title.mp3” or “01_title.mp3” set the number and title for you. You can rename and reorder afterwards.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => void addEmpty()}>
          <Plus size={18} aria-hidden /> Add without a file
        </button>
      </div>

      <div className="glass mb-5 p-4 md:p-5">
        <Uploader accept="media" multiple showId={showId} as="episode" onUploaded={(m) => void onUploaded(m)} />
        <p className="adm-hint mt-2">Videos up to 10 GB; processing starts automatically.</p>
        {adding > 0 && (
          <p role="status" className="mt-3 text-sm text-muted">
            Creating {adding === 1 ? "an episode" : `${adding} episodes`} from the uploaded {adding === 1 ? "file" : "files"}…
          </p>
        )}
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
      {videos.length > 0 && (
        <div className="mb-3 space-y-1.5 text-sm text-muted">
          <p className="flex items-start gap-2">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span className="max-w-[70ch]">{PREPARE_EXPLAINER}</span>
          </p>
          {busyVideos > 0 && (
            <p className="pl-6 text-fg">
              {busyVideos === 1 ? "1 video is being prepared." : `${busyVideos} videos are being prepared.`} This list updates by itself. You can leave the page.
            </p>
          )}
          {failedVideos > 0 && (
            <p className="pl-6 text-accent">
              {failedVideos === 1 ? "1 video could not be prepared." : `${failedVideos} videos could not be prepared.`} It still plays as before. Tap Failed to see why, or Reprocess.
            </p>
          )}
        </div>
      )}

      {noFile > 0 && items.length > 0 && (
        <p className="mb-3 flex items-start gap-2 text-sm text-muted">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          {noFile === 1 ? "1 episode has no file yet, so viewers cannot play it." : `${noFile} episodes have no file yet, so viewers cannot play them.`}
        </p>
      )}

      <div className="glass overflow-hidden">
        {items.length === 0 ? (
          <EmptyState
            icon={<ListMusic size={22} aria-hidden />}
            title="No episodes yet"
            body="Upload audio or video files above and each one becomes an episode. Nothing shows on the site until the show is published."
          />
        ) : (
          <ol className="adm-list">
            {items.map((ep, i) => (
              <EpisodeRow
                key={ep.id}
                ep={ep}
                position={i + 1}
                first={i === 0}
                last={i === items.length - 1}
                dragging={dragId === ep.id}
                proc={procs.get(ep.id) ?? null}
                reprocessing={ep.mediaId != null && reprocessing.has(ep.mediaId)}
                onReprocess={() => void reprocess(ep)}
                rowRef={(el) => {
                  if (el) rowEls.current.set(ep.id, el);
                  else rowEls.current.delete(ep.id);
                }}
                handleRef={(el) => {
                  if (el) handleEls.current.set(ep.id, el);
                  else handleEls.current.delete(ep.id);
                }}
                onDragStart={(e) => startDrag(e, ep.id)}
                onMove={(dir) => moveBy(i, dir)}
                onAttach={() => setAttachFor(ep)}
                onDetach={() => void detach(ep)}
                onDelete={() => void remove(ep)}
              />
            ))}
          </ol>
        )}
      </div>

      {attachFor && (
        <MediaPicker
          title={attachFor.mediaId ? `Replace the file for episode ${attachFor.number}` : `Attach a file to episode ${attachFor.number}`}
          accept="media"
          onClose={() => setAttachFor(null)}
          onPick={attach}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------------------------------------ */

function EpisodeRow({
  ep,
  position,
  first,
  last,
  dragging,
  proc,
  reprocessing,
  onReprocess,
  rowRef,
  handleRef,
  onDragStart,
  onMove,
  onAttach,
  onDetach,
  onDelete,
}: {
  ep: AdminEpisode;
  position: number;
  first: boolean;
  last: boolean;
  dragging: boolean;
  proc: EpisodeProc | null;
  reprocessing: boolean;
  onReprocess: () => void;
  rowRef: (el: HTMLLIElement | null) => void;
  handleRef: (el: HTMLButtonElement | null) => void;
  onDragStart: (e: React.PointerEvent) => void;
  onMove: (dir: -1 | 1) => void;
  onAttach: () => void;
  onDetach: () => void;
  onDelete: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(ep.title);
  const [seenTitle, setSeenTitle] = useState(ep.title);
  const [free, setFree] = useState(ep.isFree);
  const [seenFree, setSeenFree] = useState(ep.isFree);
  if (ep.title !== seenTitle) {
    setSeenTitle(ep.title);
    setTitle(ep.title);
  }
  if (ep.isFree !== seenFree) {
    setSeenFree(ep.isFree);
    setFree(ep.isFree);
  }

  const commitTitle = async () => {
    const t = title.replace(/\s+/g, " ").trim();
    if (!t) {
      setTitle(ep.title);
      toast.error("An episode needs a title.");
      return;
    }
    if (t === ep.title) {
      setTitle(t);
      return;
    }
    const res = await updateEpisodeAction(ep.id, { title: t });
    if (res.ok) toast.success(res.message ?? "Title saved.");
    else {
      setTitle(ep.title);
      toast.error(res.error);
    }
  };

  const setAccess = async (isFree: boolean) => {
    if (isFree === free) return;
    setFree(isFree);
    const res = await updateEpisodeAction(ep.id, { isFree });
    if (res.ok) toast.success(res.message ?? "Saved.");
    else {
      setFree(!isFree);
      toast.error(res.error);
    }
  };

  const [fit, setFit] = useState<"fit" | "fill">(ep.videoFit ?? "fit");
  const [seenFit, setSeenFit] = useState(ep.videoFit ?? "fit");
  if ((ep.videoFit ?? "fit") !== seenFit) {
    setSeenFit(ep.videoFit ?? "fit");
    setFit(ep.videoFit ?? "fit");
  }
  const setFraming = async (next: "fit" | "fill") => {
    if (next === fit) return;
    const prev = fit;
    setFit(next);
    const res = await updateEpisodeAction(ep.id, { videoFit: next });
    if (res.ok) toast.success(res.message ?? "Saved.");
    else {
      setFit(prev);
      toast.error(res.error);
    }
  };

  const MediaIcon = ep.mediaKind === "video" ? FileVideo : FileAudio;
  const dur = ep.mediaDurationSec || proc?.durationSec || ep.durationSec;

  return (
    <li ref={rowRef} className={`px-3 py-3 md:px-4 ${dragging ? "adm-dragging" : ""}`}>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-5">
        {/* number + title + file */}
        <div className="flex min-w-0 items-start gap-1 lg:contents">
          <button
            ref={handleRef}
            type="button"
            className="adm-handle icon-btn -ml-1 shrink-0 text-muted hover:text-fg lg:order-1"
            aria-label={`Reorder episode ${position}. Drag, or use the arrow keys.`}
            onPointerDown={onDragStart}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                onMove(-1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                onMove(1);
              }
            }}
          >
            <GripVertical size={20} aria-hidden />
          </button>

          <div className="min-w-0 flex-1 lg:order-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-11 min-w-8 shrink-0 items-center justify-center text-sm font-semibold tabular-nums text-muted" aria-hidden>
                {position}
              </span>
              <input
                value={title}
                maxLength={LIMITS.episodeTitle}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => void commitTitle()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") {
                    setTitle(ep.title);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                aria-label={`Title of episode ${position}`}
                className="glass-input adm-input !bg-transparent !shadow-none"
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-10 text-[0.8125rem] text-muted">
              {ep.mediaId ? (
                <>
                  <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                    <MediaIcon size={15} className="shrink-0" aria-hidden />
                    <span className="truncate">{ep.mediaName}</span>
                  </span>
                  <span className="tabular-nums">
                    {[dur ? formatDuration(dur) : "", ep.mediaSize ? formatBytes(ep.mediaSize) : ""].filter(Boolean).join(" · ")}
                  </span>
                  {proc && proc.status !== "none" && <ProcessingBadge status={proc.status} error={proc.error} />}
                  {proc && proc.audioMediaId != null && <AudioReadyTick />}
                  {proc?.status === "failed" && (
                    <ReprocessButton busy={reprocessing} onClick={onReprocess} label={`Reprocess the video of episode ${position}`} />
                  )}
                  <button type="button" className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-accent hover:underline" onClick={onAttach}>
                    <Paperclip size={14} aria-hidden /> Replace
                  </button>
                  <button type="button" className="inline-flex min-h-[44px] items-center gap-1 font-semibold hover:text-fg" onClick={onDetach}>
                    <Unlink size={14} aria-hidden /> Detach
                  </button>
                </>
              ) : (
                <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-accent hover:underline" onClick={onAttach}>
                  <Paperclip size={14} aria-hidden /> No file yet. Attach one
                </button>
              )}
            </div>
          </div>
        </div>

        {/* access, publish, reorder, delete */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 lg:order-3 lg:flex-nowrap lg:pl-0">
          <div className="adm-seg" role="group" aria-label={`Access for episode ${position}`}>
            <button type="button" aria-pressed={free} onClick={() => void setAccess(true)}>
              Free
            </button>
            <button type="button" aria-pressed={!free} onClick={() => void setAccess(false)}>
              Paid
            </button>
          </div>
          {ep.mediaKind === "video" && (
            <div
              className="adm-seg"
              role="group"
              aria-label={`Picture framing for episode ${position}`}
              title="Fit: the whole picture is always visible (black bars if the shapes differ). Fill: the picture fills the frame and the edges are cropped. Black bars inside the file are removed automatically."
            >
              <button type="button" aria-pressed={fit === "fit"} onClick={() => void setFraming("fit")}>
                Fit
              </button>
              <button type="button" aria-pressed={fit === "fill"} onClick={() => void setFraming("fill")}>
                Fill
              </button>
            </div>
          )}
          <PublishSwitch kind="episode" id={ep.id} status={ep.status} />
          <div className="ml-auto flex items-center lg:ml-0">
            <button type="button" className="icon-btn" aria-label={`Move episode ${position} up`} disabled={first} onClick={() => onMove(-1)}>
              <ChevronUp size={20} aria-hidden />
            </button>
            <button type="button" className="icon-btn" aria-label={`Move episode ${position} down`} disabled={last} onClick={() => onMove(1)}>
              <ChevronDown size={20} aria-hidden />
            </button>
            <button type="button" className="icon-btn text-muted hover:text-accent" aria-label={`Delete episode ${position}`} onClick={onDelete}>
              <Trash2 size={19} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
