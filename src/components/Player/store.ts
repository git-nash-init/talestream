"use client";
import { useSyncExternalStore } from "react";
import { flushProgress, getProgress, setProgress } from "@/lib/progress";
import { createEngine, type EngineSnapshot } from "./engine";
import { modeOf, resolvePlayback, type Channel, type PlayerMode } from "./source";
import { isLocked, toPlayEpisodes, type PlayEpisode, type PlayShow } from "./types";

/**
 * Global (module-level) player store. Lives across client-side navigations so the
 * watch page and the MiniPlayer share one playback session.
 */

export type { PlayerMode, Channel } from "./source";

export interface PlayerState extends EngineSnapshot {
  show: PlayShow | null;
  episodes: PlayEpisode[];
  episode: PlayEpisode | null;
  /** which stage is shown: "audio" only for an episode whose own file is audio */
  mode: PlayerMode;
  /** what is actually playing: audio file, video file, or the simulation */
  channel: Channel;
  autoAdvance: boolean;
  /** true when auto-advance stopped because the next episode is locked */
  blockedByPaywall: boolean;
  /** viewer has an active subscription (set by components that know the viewer) */
  subscriber: boolean;
  /** the viewer lookup has finished (false while /api/me is still loading) */
  viewerReady: boolean;
  /** true when the current episode is a real file (not simulated) */
  real: boolean;
}

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

const LAST_KEY = "ts:last";
const LAST_EPS_KEY = "ts:last-eps";
const SETTINGS_KEY = "ts:settings";

const engine = createEngine();
let state: PlayerState = {
  ...engine.snapshot(),
  show: null,
  episodes: [],
  episode: null,
  mode: "video",
  channel: "sim",
  autoAdvance: true,
  blockedByPaywall: false,
  subscriber: false,
  viewerReady: false,
  real: false,
};
const SERVER_STATE = state;
const listeners = new Set<() => void>();
let lastSavedSec = -1;
let prefsApplied = false;
let wantPlay = false;

function emit(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Saved Settings (My Space): default autoplay-next + playback speed, applied once per page load. */
function applyPrefs() {
  if (prefsApplied || typeof window === "undefined") return;
  prefsApplied = true;
  const p = readJSON<{ autoplay?: boolean; speed?: number }>(SETTINGS_KEY, {});
  if (typeof p.speed === "number" && (SPEEDS as readonly number[]).includes(p.speed)) engine.setRate(p.speed);
  if (typeof p.autoplay === "boolean") emit({ autoAdvance: p.autoplay });
}

function save(force = false) {
  const { show, episode, position } = state;
  if (!show || !episode) return;
  const sec = Math.floor(position);
  if (!force && Math.abs(sec - lastSavedSec) < 5) return;
  lastSavedSec = sec;
  setProgress({ showSlug: show.slug, episode: episode.number, positionSec: sec }, { flush: force });
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ show, episode: episode.number, positionSec: sec }));
  } catch {
    /* storage unavailable */
  }
}

function setMediaSession(show: PlayShow, ep: PlayEpisode) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  try {
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: ep.title,
      artist: show.title,
      album: "TaleStream",
      artwork: show.coverUrl ? [{ src: show.coverUrl }] : [],
    });
    ms.setActionHandler("play", () => player.play());
    ms.setActionHandler("pause", () => player.pause());
    ms.setActionHandler("previoustrack", () => player.prev());
    ms.setActionHandler("nexttrack", () => player.next());
    ms.setActionHandler("seekbackward", () => player.skip(-10));
    ms.setActionHandler("seekforward", () => player.skip(30));
    ms.setActionHandler("seekto", (d) => typeof d.seekTime === "number" && player.seek(d.seekTime));
  } catch {
    /* unsupported action */
  }
}

let lastSessionSync = 0;
let lastSessionPlaying: boolean | null = null;

/** Lock-screen / notification controls: play state + scrubber position (throttled, it does not need 4 Hz). */
function syncMediaSession() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !state.episode) return;
  try {
    const ms = navigator.mediaSession;
    if (lastSessionPlaying !== state.playing) {
      lastSessionPlaying = state.playing;
      ms.playbackState = state.playing ? "playing" : "paused";
    }
    const now = Date.now();
    if (now - lastSessionSync < 1000 && state.playing) return;
    lastSessionSync = now;
    if (state.duration > 0 && isFinite(state.duration)) {
      ms.setPositionState({ duration: state.duration, playbackRate: state.rate || 1, position: Math.min(Math.max(state.position, 0), state.duration) });
    }
  } catch {
    /* unsupported */
  }
}

engine.onChange(() => {
  const snap = engine.snapshot();
  emit({ ...snap, real: !!engine.isReal });
  if (state.playing) save();
  syncMediaSession();
});

engine.onEnded(() => {
  save(true);
  const { show, episode, episodes, autoAdvance, subscriber } = state;
  if (!show || !episode || !autoAdvance) return;
  const next = episodes[episodes.findIndex((e) => e.number === episode.number) + 1];
  if (!next) return;
  if (isLocked(next, subscriber)) {
    emit({ blockedByPaywall: true });
    return;
  }
  player.load(show, episodes, next.number, { autoplay: true, startAt: 0 });
});

if (typeof window !== "undefined") {
  // back online after a dropped connection: pick up where playback stopped, no tap needed
  window.addEventListener("online", () => {
    if (state.error && state.errorKind === "network" && state.episode) player.retry();
  });
  window.addEventListener("pagehide", () => {
    save(true);
    flushProgress();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      save(true);
      flushProgress();
    }
  });
}

export const player = {
  get: () => state,

  /** Load an episode. Resumes from saved progress for the same episode unless startAt is given. */
  load(show: PlayShow, episodes: PlayEpisode[], episodeNumber: number, opts: { autoplay?: boolean; startAt?: number } = {}) {
    const ep = episodes.find((e) => e.number === episodeNumber) ?? episodes[0];
    if (!ep) return;
    applyPrefs();
    if (state.show && state.episode) save(true);
    let startAt = opts.startAt;
    if (startAt === undefined) {
      const p = getProgress(show.slug);
      startAt = p && p.episode === ep.number && p.positionSec < ep.durationSec - 5 ? p.positionSec : 0;
    }
    const locked = isLocked(ep, state.subscriber);
    wantPlay = !!opts.autoplay;
    const r = resolvePlayback(ep, locked);
    emit({ show, episodes, episode: ep, blockedByPaywall: false, mode: modeOf(ep), channel: r.channel });
    engine.load({ id: `${show.slug}:${ep.number}`, durationSec: ep.durationSec, src: r.src, kind: r.element }, startAt);
    emit({ real: !!engine.isReal });
    lastSavedSec = -1;
    setMediaSession(show, ep);
    try {
      localStorage.setItem(LAST_EPS_KEY, JSON.stringify(episodes));
    } catch {
      /* storage unavailable */
    }
    if (!locked) {
      save(true);
      if (opts.autoplay) engine.play();
    }
  },

  play: () => {
    const { episode, subscriber } = state;
    if (episode && !isLocked(episode, subscriber)) engine.play();
  },
  pause: () => {
    engine.pause();
    save(true);
  },
  toggle: () => (state.playing ? player.pause() : player.play()),
  seek: (sec: number) => {
    engine.seek(sec);
    save(true);
  },
  skip: (delta: number) => player.seek(state.position + delta),
  setRate: (r: number) => engine.setRate(r),
  setVolume: (v: number) => engine.setVolume(v),
  toggleMute: () => engine.setMuted(!state.muted),
  /** Reload the current file at the last good position and play (Retry button, or back online). */
  retry() {
    if (!state.episode) return;
    if (engine.isReal) engine.retry?.();
    else engine.play();
  },
  /** iPhone Safari cannot fullscreen a div: hand the video to the native player instead. */
  nativeFullscreen: () => !!engine.nativeFullscreen?.(),
  setAutoAdvance: (autoAdvance: boolean) => emit({ autoAdvance }),

  /** Tell the store who is watching. Unlocks (and resumes) a paid episode that was waiting for the viewer lookup. */
  setViewer(subscriber: boolean, ready: boolean) {
    const was = state.subscriber;
    if (subscriber === was && ready === state.viewerReady) return;
    emit({ subscriber, viewerReady: ready });
    const { show, episodes, episode, position } = state;
    if (subscriber && !was && show && episode && !episode.isFree) {
      player.load(show, episodes, episode.number, { autoplay: wantPlay, startAt: position });
    }
  },

  next() {
    const { show, episodes, episode, subscriber } = state;
    if (!show || !episode) return;
    const next = episodes[episodes.findIndex((e) => e.number === episode.number) + 1];
    if (!next) return;
    const resume = state.playing && !isLocked(next, subscriber);
    player.load(show, episodes, next.number, { autoplay: resume, startAt: 0 });
  },
  prev() {
    const { show, episodes, episode } = state;
    if (!show || !episode) return;
    const i = episodes.findIndex((e) => e.number === episode.number);
    if (state.position > 5 || i <= 0) player.seek(0);
    else player.load(show, episodes, episodes[i - 1].number, { autoplay: state.playing, startAt: 0 });
  },

  /** Video mode: mount the real <video> inside `host`; null hands it back to the hidden holder. */
  attachVideo: (host: HTMLElement | null) => engine.attachVideo?.(host),

  /** Close the session (MiniPlayer "x"). Progress is kept. */
  close() {
    save(true);
    engine.pause();
    try {
      localStorage.removeItem(LAST_KEY);
      localStorage.removeItem(LAST_EPS_KEY);
    } catch {
      /* storage unavailable */
    }
    emit({ show: null, episode: null, episodes: [] });
  },

  /** Restore the most recent session (paused) so the MiniPlayer can show it after a reload. */
  restoreLast() {
    if (state.show) return;
    const last = readJSON<{ show?: PlayShow; episode?: number; positionSec?: number } | null>(LAST_KEY, null);
    const eps = toPlayEpisodes(readJSON<PlayEpisode[]>(LAST_EPS_KEY, [])); // older saves lack the audio fields
    if (last?.show && eps.length && typeof last.episode === "number") {
      player.load(last.show, eps, last.episode, { startAt: last.positionSec ?? 0 });
    }
  },
};

export function usePlayer(): PlayerState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => state,
    () => SERVER_STATE,
  );
}
