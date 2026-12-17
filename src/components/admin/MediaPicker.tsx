"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LoaderCircle, Search, X, CircleAlert, Inbox } from "lucide-react";
import Uploader from "./Uploader";
import { MediaThumb } from "./ui";
import { formatBytes, formatDuration } from "./format";
import { searchMediaAction } from "@/app/admin/actions";
import { LIMITS, type MediaPick } from "./types";
import type { MediaDTO } from "@/lib/db/types";

/** Modal / bottom sheet: upload a new file or pick one that is already in the library. */
export default function MediaPicker({
  title,
  accept,
  showId,
  as,
  onClose,
  onPick,
}: {
  title: string;
  accept: "audio" | "video" | "image" | "media";
  showId?: number;
  as?: "episode" | "cover";
  onClose: () => void;
  onPick: (m: { id: number; kind: "audio" | "video" | "image" }) => void | Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<MediaPick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reqId = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  const load = useCallback(
    async (query: string) => {
      const id = ++reqId.current;
      setLoading(true);
      setError(null);
      try {
        const res = await searchMediaAction(query, accept);
        if (id !== reqId.current) return;
        if (res.ok) setItems(res.data ?? []);
        else setError(res.error);
      } catch {
        if (id === reqId.current) setError("Could not load your files. Check your connection and try again.");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [accept],
  );

  useEffect(() => {
    const t = window.setTimeout(() => void load(q), q ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [q, load]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    searchRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, []);

  const uploaded = (m: MediaDTO) => {
    void Promise.resolve(onPick({ id: m.id, kind: m.kind }));
  };

  // portal: the glass card this opens from has a backdrop-filter, which would trap the fixed layer inside it
  return createPortal(
    <div className="adm-fade fixed inset-0 z-[80] flex items-end justify-center bg-bg/70 md:items-center md:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="adm-sheet glass-strong flex max-h-[88dvh] w-full max-w-2xl flex-col !rounded-b-none md:max-h-[80dvh] md:!rounded-b-[var(--r-lg)]"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="font-display text-xl">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 adm-scroll">
          <section aria-label="Upload a new file" className="mb-5">
            <Uploader accept={accept} showId={showId} as={as} onUploaded={uploaded} />
          </section>

          <h3 className="mb-2 text-sm font-semibold text-muted">Or choose a file you already uploaded</h3>
          <div className="relative mb-3">
            <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              ref={searchRef}
              type="search"
              value={q}
              maxLength={LIMITS.search}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by file name"
              aria-label="Search files"
              className="glass-input adm-input !pl-10"
            />
          </div>

          {error ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-[var(--r-md)] border border-border p-4 text-sm">
              <p className="flex items-start gap-2">
                <CircleAlert size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden /> {error}
              </p>
              <button type="button" className="btn btn-ghost" onClick={() => void load(q)}>
                Try again
              </button>
            </div>
          ) : loading && !items ? (
            <div className="space-y-2" aria-busy>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-16 w-full" />
              ))}
            </div>
          ) : items && items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-muted">
              <Inbox size={28} aria-hidden />
              <p>{q ? "Nothing matches that search." : "No files yet. Upload one above."}</p>
            </div>
          ) : (
            <ul className={`adm-list ${loading ? "opacity-60" : ""}`}>
              {(items ?? []).map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => void Promise.resolve(onPick({ id: m.id, kind: m.kind }))}
                    className="flex min-h-[64px] w-full items-center gap-3 rounded-[var(--r-sm)] px-2 py-2 text-left hover:bg-[var(--glass-hover)]"
                  >
                    <MediaThumb kind={m.kind} src={m.url} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{m.name}</span>
                      <span className="block text-[0.8125rem] tabular-nums text-muted">
                        {formatBytes(m.sizeBytes)}
                        {m.durationSec ? ` · ${formatDuration(m.durationSec)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-accent">Use</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {loading && items && (
            <p className="mt-2 flex items-center gap-2 text-xs text-muted" aria-live="polite">
              <LoaderCircle size={14} className="adm-spin" aria-hidden /> Updating
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
