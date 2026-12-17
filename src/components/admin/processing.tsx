"use client";

/**
 * Video pipeline UI shared by the episode list and the media library:
 *  - ProcessingBadge: Queued / Processing / Ready / Failed (the reason opens on tap, also shown as a tooltip)
 *  - AudioReadyTick: "Audio track ready"
 *  - useMediaStatus: polls GET /api/admin/media/status every 5 s, only while something is queued or processing,
 *    pauses while the tab is hidden, stops by itself when everything is idle.
 *  - reprocessMedia(): POST /api/admin/media/[id]/reprocess
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock, Headphones, LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import { POLL_MS, type MediaStatusItem, type ProcessingStatus } from "./types";

const LABEL: Record<Exclude<ProcessingStatus, "none">, string> = {
  queued: "Queued",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

const HELP: Record<Exclude<ProcessingStatus, "none">, string> = {
  queued: "Waiting for its turn. Videos are prepared one at a time.",
  processing: "Being prepared now. Long videos can take a while. You can leave this page.",
  ready: "Prepared. It streams in small pieces and has an audio-only copy.",
  failed: "Preparation did not finish. The original video still plays.",
};

/* ------------------------------------------------------------------------------------------ badge */

export function ProcessingBadge({ status, error }: { status: ProcessingStatus | null | undefined; error?: string | null }) {
  const [open, setOpen] = useState(false);
  if (!status || status === "none") return null;

  const base = "inline-flex items-center gap-1.5 rounded-[var(--r-sm)] px-2.5 py-0.5 text-xs font-semibold";
  const Icon = status === "queued" ? Clock : status === "processing" ? LoaderCircle : status === "ready" ? Check : TriangleAlert;
  const icon = <Icon size={13} className={`shrink-0 ${status === "processing" ? "adm-spin" : ""}`} aria-hidden />;
  const tone =
    status === "failed"
      ? "bg-accent-soft text-accent border border-accent/50"
      : status === "ready"
        ? "border border-border bg-surface text-fg"
        : "border border-border bg-surface text-muted";
  const reason = (error ?? "").trim();

  if (status !== "failed") {
    return (
      <span className={`${base} ${tone} min-h-7`} title={HELP[status]}>
        {icon}
        {LABEL[status]}
      </span>
    );
  }

  // Failed: a real button so the reason is reachable by tap and keyboard, not only by hover.
  return (
    <>
      <button
        type="button"
        className={`${base} ${tone} min-h-[44px] cursor-pointer hover:bg-accent/25 sm:min-h-8`}
        aria-expanded={open}
        title={reason || HELP.failed}
        onClick={() => setOpen((v) => !v)}
      >
        {icon}
        Failed
        <span className="font-normal opacity-80">{open ? "Hide reason" : "Why?"}</span>
      </button>
      {open && (
        <span role="note" className="basis-full text-[0.8125rem] leading-snug text-fg">
          {reason || "No reason was recorded."} {HELP.failed}
        </span>
      )}
    </>
  );
}

export function AudioReadyTick() {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-fg"
      title="A small audio-only copy of this video exists."
    >
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-[var(--r-sm)] bg-accent text-[var(--accent-ink)]" aria-hidden>
        <Check size={11} strokeWidth={3} />
      </span>
      <Headphones size={14} className="text-muted" aria-hidden />
      Audio track ready
    </span>
  );
}

export function ReprocessButton({ busy, onClick, label }: { busy: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-[44px] items-center gap-1.5 text-[0.8125rem] font-semibold text-accent hover:underline disabled:opacity-60"
      onClick={onClick}
      disabled={busy}
      aria-label={label}
    >
      {busy ? <LoaderCircle size={14} className="adm-spin" aria-hidden /> : <RotateCw size={14} aria-hidden />}
      Reprocess
    </button>
  );
}

/* ------------------------------------------------------------------------------------------ requests */

/** Asks the server to prepare a failed video again. Resolves to an error message, or null on success. */
export async function requestReprocess(mediaId: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/admin/media/${mediaId}/reprocess`, { method: "POST", headers: { Accept: "application/json" } });
    if (res.ok) return null;
    let msg = "";
    try {
      const j = (await res.json()) as { error?: unknown; message?: unknown };
      msg = typeof j.error === "string" ? j.error : typeof j.message === "string" ? j.message : "";
    } catch {
      /* not json */
    }
    return msg || "Could not start processing again. Please try in a minute.";
  } catch {
    return "Could not reach the server. Check your connection and try again.";
  }
}

/* ------------------------------------------------------------------------------------------ polling */

/**
 * `base` is the server's view of every video on screen. While any of them (after applying fresher polled data)
 * is queued or processing, the status endpoint is polled every 5 s. When none is, the hook is idle and makes no
 * requests. Polling is skipped while the tab is hidden and resumes (with an immediate check) when it is shown.
 * `resetKey` changes whenever the server sends new data (router.refresh), which drops the polled overlay.
 * Returns the freshest known status per media id.
 */
export function useMediaStatus(
  base: { id: number; status: ProcessingStatus }[],
  resetKey: unknown,
): { fresh: Record<number, MediaStatusItem>; patch: (item: MediaStatusItem) => void } {
  const [fresh, setFresh] = useState<Record<number, MediaStatusItem>>({});
  const [seen, setSeen] = useState(resetKey);
  if (resetKey !== seen) {
    setSeen(resetKey);
    setFresh({});
  }
  const key = [
    ...new Set(base.filter((b) => (fresh[b.id]?.processingStatus ?? b.status) === "queued" || (fresh[b.id]?.processingStatus ?? b.status) === "processing").map((b) => b.id)),
  ]
    .sort((a, b) => a - b)
    .join(",");

  useEffect(() => {
    if (!key) return;
    let stopped = false;
    let timer: number | undefined;
    let ctrl: AbortController | undefined;
    let failures = 0;

    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      if (!stopped) timer = window.setTimeout(tick, ms);
    };

    const tick = async () => {
      if (stopped) return;
      if (document.hidden) return; // resumed by the visibilitychange handler
      ctrl = new AbortController();
      try {
        const res = await fetch(`/api/admin/media/status?ids=${key}`, { signal: ctrl.signal, cache: "no-store", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { items?: MediaStatusItem[] };
        if (stopped) return;
        failures = 0;
        const items = Array.isArray(body.items) ? body.items : [];
        setFresh((prev) => {
          const next = { ...prev };
          const got = new Set<number>();
          for (const it of items) {
            next[it.id] = it;
            got.add(it.id);
          }
          // a file that no longer exists is not coming back: stop waiting for it
          for (const id of key.split(",").map(Number)) {
            if (!got.has(id)) next[id] = { id, processingStatus: "none", processingError: null, audioMediaId: null, durationSec: null };
          }
          return next;
        });
      } catch {
        if (stopped || ctrl.signal.aborted) return;
        failures += 1;
      }
      // slow down after repeated errors (server restarting, offline) instead of hammering it
      schedule(failures >= 3 ? POLL_MS * 3 : POLL_MS);
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(timer);
        ctrl?.abort();
      } else {
        schedule(0);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule(POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key]);

  const patch = useCallback((item: MediaStatusItem) => setFresh((prev) => ({ ...prev, [item.id]: item })), []);
  return { fresh, patch };
}

/**
 * Announces status changes to screen readers through one polite live region (text is cleared and set
 * again on each change). Pass a stable map of id -> "status" for everything visible.
 */
export function useStatusAnnouncer(current: Record<number, { status: ProcessingStatus; label: string }>): string {
  const prev = useRef<Record<number, ProcessingStatus>>({});
  const [message, setMessage] = useState("");
  const sig = Object.entries(current)
    .map(([id, v]) => `${id}:${v.status}:${v.label}`)
    .join("|");

  useEffect(() => {
    const msgs: string[] = [];
    for (const [id, v] of Object.entries(current)) {
      const was = prev.current[Number(id)];
      if (was && was !== v.status && (v.status === "ready" || v.status === "failed" || v.status === "processing")) {
        msgs.push(`${v.label}: ${v.status === "ready" ? "ready" : v.status === "failed" ? "processing failed" : "processing started"}.`);
      }
      prev.current[Number(id)] = v.status;
    }
    if (msgs.length) setMessage(msgs.join(" "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return message;
}
