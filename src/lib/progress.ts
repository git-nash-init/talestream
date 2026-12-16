import type { ProgressEntry } from "./types";

/**
 * Client-side persistence for playback progress and the Like / Save library.
 *  - Everything is written to localStorage first (works for guests, works offline).
 *  - When a viewer is signed in (`setServerSync(true)`), progress is also POSTed to
 *    /api/me/progress (debounced) and Like / Save to /api/me/library. Server calls are best effort:
 *    any failure is swallowed and the local copy stays the source of truth for the UI.
 * All functions are safe to call on the server (they return empty values).
 */

const PROGRESS_KEY = "ts:progress";
const LIBRARY_KEY = "ts:library";
export const PROGRESS_EVENT = "ts:progress-change";
export const LIBRARY_EVENT = "ts:library-change";

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

function readJSON<T>(key: string, fallback: T): T {
  if (!hasStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown, event: string) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(event));
  } catch {
    /* quota / private mode: ignore */
  }
}

/* ---------------- server sync switch ---------------- */

let serverSync = false;
/** Called by components that know the viewer (MiniPlayer / WatchView / My Space). */
export function setServerSync(on: boolean) {
  serverSync = on;
}

/* ---------------- progress ---------------- */

type ProgressMap = Record<string, ProgressEntry>;

/** Latest progress for a show (one entry per show: last episode + position). */
export function getProgress(showSlug: string): ProgressEntry | null {
  return readJSON<ProgressMap>(PROGRESS_KEY, {})[showSlug] ?? null;
}

let pending: { slug: string; episode: number; positionSec: number } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastSentAt = 0;
const SEND_EVERY_MS = 10_000;

function sendProgress(useBeacon = false) {
  if (!pending || !serverSync || typeof window === "undefined") return;
  const body = JSON.stringify(pending);
  pending = null;
  lastSentAt = Date.now();
  try {
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/me/progress", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/me/progress", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch {
    /* best effort */
  }
}

function queueProgress(entry: { slug: string; episode: number; positionSec: number }, flush: boolean) {
  if (!serverSync) return;
  pending = entry;
  if (timer) clearTimeout(timer);
  const wait = flush ? 1200 : Math.max(0, SEND_EVERY_MS - (Date.now() - lastSentAt));
  timer = setTimeout(() => {
    timer = null;
    sendProgress();
  }, wait);
}

/** Send whatever is queued right now (tab hidden / closing). */
export function flushProgress() {
  if (timer) clearTimeout(timer);
  timer = null;
  sendProgress(true);
}

export function setProgress(entry: Omit<ProgressEntry, "updatedAt"> & { updatedAt?: string }, opts: { flush?: boolean } = {}) {
  const map = readJSON<ProgressMap>(PROGRESS_KEY, {});
  const positionSec = Math.max(0, Math.floor(entry.positionSec));
  map[entry.showSlug] = {
    showSlug: entry.showSlug,
    episode: entry.episode,
    positionSec,
    updatedAt: entry.updatedAt ?? new Date().toISOString(),
  };
  writeJSON(PROGRESS_KEY, map, PROGRESS_EVENT);
  queueProgress({ slug: entry.showSlug, episode: entry.episode, positionSec }, !!opts.flush);
}

export function clearProgress(showSlug: string) {
  const map = readJSON<ProgressMap>(PROGRESS_KEY, {});
  delete map[showSlug];
  writeJSON(PROGRESS_KEY, map, PROGRESS_EVENT);
}

/** All shows with progress, most recently played first. */
export function getContinueWatching(limit = 20): ProgressEntry[] {
  return Object.values(readJSON<ProgressMap>(PROGRESS_KEY, {}))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

/* ---------------- like / save library ---------------- */

export type LibraryKind = "liked" | "saved";
type Library = Record<LibraryKind, string[]>;

function readLibrary(): Library {
  const lib = readJSON<Partial<Library>>(LIBRARY_KEY, {});
  return { liked: lib.liked ?? [], saved: lib.saved ?? [] };
}

export function getLibrary(kind: LibraryKind): string[] {
  return readLibrary()[kind];
}

export function isInLibrary(kind: LibraryKind, showSlug: string): boolean {
  return readLibrary()[kind].includes(showSlug);
}

const ACTION: Record<LibraryKind, "like" | "save"> = { liked: "like", saved: "save" };

/** Toggles membership locally (and on the server for signed-in viewers) and returns the new local state. */
export function toggleLibrary(kind: LibraryKind, showSlug: string): boolean {
  const lib = readLibrary();
  const has = lib[kind].includes(showSlug);
  lib[kind] = has ? lib[kind].filter((s) => s !== showSlug) : [showSlug, ...lib[kind]];
  writeJSON(LIBRARY_KEY, lib, LIBRARY_EVENT);
  if (serverSync) {
    void fetch("/api/me/library", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: showSlug, action: ACTION[kind] }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ on?: boolean }>) : null))
      .then((j) => {
        // the server is authoritative: reconcile if it disagrees with the optimistic value
        if (j && typeof j.on === "boolean" && j.on !== !has) setLocalLibrary(kind, showSlug, j.on);
      })
      .catch(() => {});
  }
  return !has;
}

function setLocalLibrary(kind: LibraryKind, slug: string, on: boolean) {
  const lib = readLibrary();
  const without = lib[kind].filter((s) => s !== slug);
  lib[kind] = on ? [slug, ...without] : without;
  writeJSON(LIBRARY_KEY, lib, LIBRARY_EVENT);
}

let pulled = false;
/**
 * Once per page load for a signed-in viewer: take the server's liked / saved lists and push any
 * guest-only items up. Best effort; resolves to false when the server could not be reached.
 */
export async function pullLibrary(): Promise<boolean> {
  if (!serverSync || pulled || typeof window === "undefined") return false;
  try {
    const r = await fetch("/api/me/library", { credentials: "same-origin" });
    if (!r.ok) return false;
    const j = (await r.json()) as { liked?: { slug: string }[]; saved?: { slug: string }[] };
    pulled = true;
    const remote: Library = { liked: (j.liked ?? []).map((s) => s.slug), saved: (j.saved ?? []).map((s) => s.slug) };
    const local = readLibrary();
    for (const kind of ["liked", "saved"] as const) {
      const onlyLocal = local[kind].filter((s) => !remote[kind].includes(s));
      for (const slug of onlyLocal) {
        await fetch("/api/me/library", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug, action: ACTION[kind] }),
        }).catch(() => {});
      }
      local[kind] = [...onlyLocal, ...remote[kind]];
    }
    writeJSON(LIBRARY_KEY, local, LIBRARY_EVENT);
    return true;
  } catch {
    return false;
  }
}
