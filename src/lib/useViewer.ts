"use client";
/**
 * Client hook for the signed-in viewer (Google). One shared fetch of GET /api/me per page
 * load, shared across every component that uses the hook.
 *
 *   const { viewer, loading, signOut, refresh } = useViewer();
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { ViewerDTO } from "@/lib/db/types";

interface State {
  viewer: ViewerDTO | null;
  loading: boolean;
}

let state: State = { viewer: null, loading: true };
let inflight: Promise<void> | null = null;
let loadedOnce = false;
const listeners = new Set<() => void>();
const SERVER_STATE: State = { viewer: null, loading: true };

function setState(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function load(force = false): Promise<void> {
  if (inflight) return inflight;
  if (loadedOnce && !force) return Promise.resolve();
  inflight = fetch("/api/me", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? (r.json() as Promise<{ viewer: ViewerDTO | null }>) : { viewer: null }))
    .then((d) => setState({ viewer: d?.viewer ?? null, loading: false }))
    .catch(() => setState({ viewer: null, loading: false }))
    .finally(() => {
      loadedOnce = true;
      inflight = null;
    });
  return inflight;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useViewer(): {
  viewer: ViewerDTO | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
} {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );

  useEffect(() => {
    void load();
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      /* the cookie may survive a network error; state is cleared locally regardless */
    }
    setState({ viewer: null, loading: false });
  }, []);

  const refresh = useCallback(() => load(true), []);

  return { viewer: s.viewer, loading: s.loading, signOut, refresh };
}
