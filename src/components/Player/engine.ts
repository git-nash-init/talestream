/**
 * Media engine abstraction. The UI only talks to `MediaEngine`.
 *  - SimulatedEngine: timer-driven fake playback, used when an episode has no file yet.
 *  - HtmlMediaEngine: a real `<audio>` + `<video>` pair streaming `/api/media/<id>` (HTTP Range). Exactly ONE of
 *    them holds a source at any time; the other has its `src` removed and `load()` called so it opens no connection.
 *  - createEngine(): a router that picks one per loaded source.
 */

export interface MediaSource {
  /** Stable id, e.g. `${showSlug}:${episode}` */
  id: string;
  durationSec: number;
  /** Real media URL (e.g. `/api/media/12`). When absent the simulated engine is used. */
  src?: string;
  /** Which element plays `src`: an `<audio>` for audio files, a `<video>` for video files. */
  kind?: "audio" | "video";
}

export interface EngineSnapshot {
  position: number;
  duration: number;
  playing: boolean;
  rate: number;
  volume: number; // 0..1
  muted: boolean;
  /** true while a real source is stalled waiting for data (loading, seeking, or out of buffer) */
  buffering: boolean;
  /** end (seconds) of the buffered range that contains the playhead; 0 when unknown */
  bufferedEnd: number;
  /** set when a real source failed to load or has been stalled too long */
  error: string | null;
  /** "network" errors are worth retrying (and auto-retry when the browser comes back online) */
  errorKind: "network" | "media" | null;
}

export interface MediaEngine {
  load(source: MediaSource, startAt?: number, autoplay?: boolean): void;
  play(): void;
  pause(): void;
  seek(sec: number): void;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  snapshot(): EngineSnapshot;
  /** Called on every state change (incl. time ticks). */
  onChange(fn: () => void): () => void;
  /** Called once when the current source reaches its end. */
  onEnded(fn: () => void): () => void;
  /** Real engines only: mount the <video> element inside `host` (video mode), or return it to the hidden holder with null. */
  attachVideo?(host: HTMLElement | null): void;
  /** Real engines only: reload the current file at the last good position and play. */
  retry?(): void;
  /** Real engines only: iOS-style native fullscreen of the video element. Returns false when unsupported. */
  nativeFullscreen?(): boolean;
  /** true when the current source is backed by a real file */
  readonly isReal?: boolean;
}

const TICK_MS = 250;
const STALL_ERROR_MS = 20_000;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

const BASE: EngineSnapshot = { position: 0, duration: 0, playing: false, rate: 1, volume: 0.8, muted: false, buffering: false, bufferedEnd: 0, error: null, errorKind: null };

/* ---------------------------------------------------------------- simulated */

/** Timer-driven fake playback: advances `position` by `rate` seconds per real second. */
export class SimulatedEngine implements MediaEngine {
  private s: EngineSnapshot = { ...BASE };
  private timer: ReturnType<typeof setInterval> | null = null;
  private changeFns = new Set<() => void>();
  private endFns = new Set<() => void>();
  readonly isReal = false;

  private set(patch: Partial<EngineSnapshot>) {
    this.s = { ...this.s, ...patch };
    this.changeFns.forEach((f) => f());
  }

  private startTimer() {
    if (this.timer) return;
    let last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      const dt = (now - last) / 1000;
      last = now;
      const next = this.s.position + dt * this.s.rate;
      if (next >= this.s.duration) {
        this.stopTimer();
        this.set({ position: this.s.duration, playing: false });
        this.endFns.forEach((f) => f());
      } else {
        this.set({ position: next });
      }
    }, TICK_MS);
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  load(source: MediaSource, startAt = 0) {
    this.stopTimer();
    this.set({ duration: source.durationSec, position: clamp(startAt, 0, source.durationSec), playing: false, buffering: false, bufferedEnd: 0, error: null, errorKind: null });
  }
  play() {
    if (!this.s.duration) return;
    if (this.s.position >= this.s.duration) this.s.position = 0;
    this.set({ playing: true });
    this.startTimer();
  }
  pause() {
    this.stopTimer();
    this.set({ playing: false });
  }
  seek(sec: number) {
    this.set({ position: clamp(sec, 0, this.s.duration) });
  }
  setRate(rate: number) {
    this.set({ rate });
  }
  setVolume(volume: number) {
    const v = clamp(volume, 0, 1);
    this.set({ volume: v, muted: v === 0 });
  }
  setMuted(muted: boolean) {
    this.set({ muted, volume: !muted && this.s.volume === 0 ? 0.5 : this.s.volume });
  }
  snapshot() {
    return this.s;
  }
  onChange(fn: () => void) {
    this.changeFns.add(fn);
    return () => void this.changeFns.delete(fn);
  }
  onEnded(fn: () => void) {
    this.endFns.add(fn);
    return () => void this.endFns.delete(fn);
  }
}

/* --------------------------------------------------------------------- real */

const NETWORK_MSG = "Connection lost. Retry to pick up where you left off.";
const MEDIA_MSG = "This episode could not be played.";

const SYNC_EVENTS = [
  "timeupdate",
  "durationchange",
  "ratechange",
  "volumechange",
  "play",
  "pause",
  "seeking",
  "seeked",
  "playing",
  "canplay",
  "canplaythrough",
  "waiting",
  "stalled",
  "progress",
  "loadedmetadata",
] as const;

/**
 * Owns a hidden `<audio>` and `<video>` element. The elements live in a holder on <body> so playback survives
 * navigation; the video-mode stage borrows the `<video>` with `attachVideo`.
 * Only the element that matches the current source has a `src`; `release()` drops the other one's connection.
 */
export class HtmlMediaEngine implements MediaEngine {
  private audio: HTMLAudioElement | null = null;
  private video: HTMLVideoElement | null = null;
  private el: HTMLMediaElement | null = null;
  private holder: HTMLElement | null = null;
  private source: MediaSource | null = null;
  private s: EngineSnapshot = { ...BASE };
  private fallbackDuration = 0;
  private pendingStart = 0;
  private lastGood = 0;
  private stalled = false;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private changeFns = new Set<() => void>();
  private endFns = new Set<() => void>();
  private ended = false;
  readonly isReal = true;

  private ensureHolder(): HTMLElement {
    if (this.holder) return this.holder;
    const holder = document.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1";
    document.body.appendChild(holder);
    this.holder = holder;
    return holder;
  }

  private make(kind: "audio" | "video"): HTMLMediaElement {
    const holder = this.ensureHolder();
    const el = document.createElement(kind) as HTMLMediaElement;
    el.preload = "metadata"; // never pull the whole file: the browser buffers ahead of the playhead on its own
    el.controls = false;
    el.setAttribute("controlslist", "nodownload noremoteplayback");
    if (el instanceof HTMLVideoElement) {
      el.playsInline = true;
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");
      el.style.cssText = "width:100%;height:100%;display:block;object-fit:contain;background:#000";
    }
    holder.appendChild(el);

    const sync = () => {
      if (el === this.el) this.sync();
    };
    for (const ev of SYNC_EVENTS) el.addEventListener(ev, sync);
    el.addEventListener("loadedmetadata", () => {
      if (el !== this.el) return;
      const dur = isFinite(el.duration) ? el.duration : Infinity;
      if (this.pendingStart > 0 && this.pendingStart < dur && Math.abs(el.currentTime - this.pendingStart) > 0.5) {
        try {
          el.currentTime = this.pendingStart;
        } catch {
          /* ignore */
        }
      }
      this.pendingStart = 0;
      this.sync();
    });
    el.addEventListener("ended", () => {
      if (el !== this.el) return;
      this.ended = true;
      this.sync();
      this.endFns.forEach((f) => f());
    });
    el.addEventListener("error", () => {
      if (el !== this.el) return;
      this.sync();
    });
    return el;
  }

  private pick(kind: "audio" | "video"): HTMLMediaElement {
    if (kind === "audio") return (this.audio ??= this.make("audio") as HTMLAudioElement);
    return (this.video ??= this.make("video") as HTMLVideoElement);
  }

  private static drop(el: HTMLMediaElement | null) {
    if (!el) return;
    el.pause();
    el.removeAttribute("src");
    el.load(); // aborts the in-flight request and frees the buffer
  }

  private clearStall() {
    if (this.stallTimer) clearTimeout(this.stallTimer);
    this.stallTimer = null;
    this.stalled = false;
  }

  private sync() {
    const el = this.el;
    if (!el) return;
    const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : this.fallbackDuration;
    const err = el.error;
    // code 1 (aborted) is us switching sources, not a failure
    const failed = !!err && err.code !== 1;
    const buffering = !failed && (el.seeking || !el.paused) && el.readyState < 3 && !el.ended;

    if (buffering) {
      if (!this.stallTimer && !this.stalled) {
        this.stallTimer = setTimeout(() => {
          this.stallTimer = null;
          this.stalled = true;
          this.sync();
        }, STALL_ERROR_MS);
      }
    } else if (this.stallTimer || this.stalled) this.clearStall();

    if (!failed && el.currentTime > 0) this.lastGood = el.currentTime;

    let bufferedEnd = 0;
    try {
      const b = el.buffered;
      const t = el.currentTime;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) >= bufferedEnd) bufferedEnd = b.end(i);
    } catch {
      /* ignore */
    }

    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const errorKind: EngineSnapshot["errorKind"] = failed ? (err!.code === 2 || offline ? "network" : "media") : this.stalled ? "network" : null;
    this.s = {
      // before metadata arrives, a resume position is held by us (some browsers report 0 until then)
      position: this.pendingStart > 0 && el.readyState === 0 ? this.pendingStart : el.currentTime || 0,
      duration: dur,
      playing: !el.paused && !el.ended && !failed,
      rate: el.playbackRate || 1,
      volume: el.volume,
      muted: el.muted,
      buffering,
      bufferedEnd,
      error: errorKind === "network" ? NETWORK_MSG : errorKind === "media" ? MEDIA_MSG : null,
      errorKind,
    };
    this.changeFns.forEach((f) => f());
  }

  load(source: MediaSource, startAt = 0, autoplay = false) {
    const kind = source.kind ?? "video";
    const el = this.pick(kind);
    // the other element must not hold a connection: only the file being played is ever downloaded
    HtmlMediaEngine.drop(el === this.audio ? this.video : this.audio);
    this.clearStall();
    this.el = el;
    this.source = source;
    this.ended = false;
    this.fallbackDuration = source.durationSec;
    this.pendingStart = Math.max(0, startAt);
    this.lastGood = this.pendingStart;
    const rate = this.s.rate;
    el.pause();
    el.volume = this.s.volume;
    el.muted = this.s.muted;
    el.setAttribute("src", source.src ?? "");
    el.defaultPlaybackRate = rate;
    el.playbackRate = rate;
    el.load();
    if (this.pendingStart > 0) {
      // before metadata this sets the "default playback start position"; loadedmetadata re-applies it as a fallback
      try {
        el.currentTime = this.pendingStart;
      } catch {
        /* ignore */
      }
    }
    this.s = { ...this.s, position: this.pendingStart, duration: source.durationSec, playing: false, buffering: false, bufferedEnd: 0, error: null, errorKind: null };
    this.changeFns.forEach((f) => f());
    if (autoplay) this.play();
  }

  retry() {
    if (!this.source) return;
    this.load(this.source, this.lastGood, true);
  }

  play() {
    const el = this.el;
    if (!el) return;
    if (this.ended || (isFinite(el.duration) && el.duration > 0 && el.currentTime >= el.duration - 0.25)) {
      el.currentTime = 0;
      this.ended = false;
    }
    const p = el.play();
    p?.catch((e: unknown) => {
      // NotAllowedError = autoplay blocked: just stay paused, the user taps Play.
      if ((e as Error)?.name === "AbortError") return;
      this.sync();
    });
  }
  pause() {
    this.el?.pause();
  }
  seek(sec: number) {
    const el = this.el;
    if (!el) return;
    const max = isFinite(el.duration) && el.duration > 0 ? el.duration : this.fallbackDuration;
    const t = clamp(sec, 0, max);
    el.currentTime = t; // exact seek: the server answers Range requests, so the browser only fetches around the target
    this.ended = false;
    this.lastGood = t;
    this.sync();
  }
  setRate(rate: number) {
    this.s = { ...this.s, rate };
    if (this.el) {
      this.el.defaultPlaybackRate = rate;
      this.el.playbackRate = rate;
    } else this.changeFns.forEach((f) => f());
  }
  setVolume(volume: number) {
    const v = clamp(volume, 0, 1);
    this.s = { ...this.s, volume: v, muted: v === 0 };
    if (this.el) {
      this.el.volume = v;
      this.el.muted = v === 0;
    }
    this.changeFns.forEach((f) => f());
  }
  setMuted(muted: boolean) {
    const volume = !muted && this.s.volume === 0 ? 0.5 : this.s.volume;
    this.s = { ...this.s, muted, volume };
    if (this.el) {
      this.el.volume = volume;
      this.el.muted = muted;
    }
    this.changeFns.forEach((f) => f());
  }
  snapshot() {
    return this.s;
  }
  onChange(fn: () => void) {
    this.changeFns.add(fn);
    return () => void this.changeFns.delete(fn);
  }
  onEnded(fn: () => void) {
    this.endFns.add(fn);
    return () => void this.endFns.delete(fn);
  }
  /** Stop and release every file (used when switching to simulated playback). */
  release() {
    this.clearStall();
    HtmlMediaEngine.drop(this.audio);
    HtmlMediaEngine.drop(this.video);
    this.el = null;
    this.source = null;
  }
  attachVideo(host: HTMLElement | null) {
    const el = this.video;
    if (!el) return;
    if (host) host.appendChild(el);
    else if (this.holder && el.parentElement !== this.holder) this.holder.appendChild(el);
  }
  nativeFullscreen() {
    const el = this.video as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el || this.el !== el || typeof el.webkitEnterFullscreen !== "function") return false;
    try {
      el.webkitEnterFullscreen();
      return true;
    } catch {
      return false;
    }
  }
}

/* ------------------------------------------------------------------- router */

/** Picks HtmlMediaEngine when the source has a `src`, SimulatedEngine otherwise. One state, one set of listeners. */
class RoutedEngine implements MediaEngine {
  private sim = new SimulatedEngine();
  private real: HtmlMediaEngine | null = null;
  private active: MediaEngine = this.sim;
  private changeFns = new Set<() => void>();
  private endFns = new Set<() => void>();
  private prefs = { rate: 1, volume: 0.8, muted: false };

  constructor() {
    this.sim.onChange(() => this.active === this.sim && this.changeFns.forEach((f) => f()));
    this.sim.onEnded(() => this.active === this.sim && this.endFns.forEach((f) => f()));
  }

  private getReal() {
    if (!this.real) {
      const r = new HtmlMediaEngine();
      r.onChange(() => this.active === r && this.changeFns.forEach((f) => f()));
      r.onEnded(() => this.active === r && this.endFns.forEach((f) => f()));
      this.real = r;
    }
    return this.real;
  }

  get isReal() {
    return this.active === this.real;
  }

  load(source: MediaSource, startAt = 0, autoplay = false) {
    const useReal = !!source.src && typeof document !== "undefined";
    const next: MediaEngine = useReal ? this.getReal() : this.sim;
    if (next !== this.active) {
      this.active.pause();
      if (this.active === this.real) this.real?.release();
    }
    this.active = next;
    // carry the listener's preferences across engines
    next.setRate(this.prefs.rate);
    next.setVolume(this.prefs.muted ? 0 : this.prefs.volume);
    if (this.prefs.muted) next.setMuted(true);
    next.load(source, startAt);
    if (autoplay) next.play();
  }
  retry() {
    if (this.active === this.real) this.real?.retry();
  }
  nativeFullscreen() {
    return this.active === this.real ? !!this.real?.nativeFullscreen() : false;
  }
  play() { this.active.play(); }
  pause() { this.active.pause(); }
  seek(sec: number) { this.active.seek(sec); }
  setRate(rate: number) {
    this.prefs.rate = rate;
    this.active.setRate(rate);
  }
  setVolume(volume: number) {
    this.prefs.volume = volume;
    this.prefs.muted = volume === 0;
    this.active.setVolume(volume);
  }
  setMuted(muted: boolean) {
    this.prefs.muted = muted;
    this.active.setMuted(muted);
    if (!muted && this.prefs.volume === 0) this.prefs.volume = this.active.snapshot().volume;
  }
  snapshot() { return this.active.snapshot(); }
  onChange(fn: () => void) {
    this.changeFns.add(fn);
    return () => void this.changeFns.delete(fn);
  }
  onEnded(fn: () => void) {
    this.endFns.add(fn);
    return () => void this.endFns.delete(fn);
  }
  attachVideo(host: HTMLElement | null) { this.real?.attachVideo(host); }
}

export function createEngine(): MediaEngine {
  return new RoutedEngine();
}
