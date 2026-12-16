"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Lock, Maximize2, Minimize2, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX, WifiOff } from "lucide-react";
import Lottie from "./SafeLottie";
import Cover from "./Cover";
import SeekBar from "./SeekBar";
import SpeedMenu from "./SpeedMenu";
import { useFrameRatio } from "./frameRatio";
import { DEFAULT_VIDEO_CSS, pictureCss } from "./framing";
import { player, usePlayer } from "./store";
import type { Channel, PlayerMode } from "./source";
import type { PlayEpisode, PlayShow } from "./types";

const HIDE_AFTER_MS = 3000;

/**
 * The visual surface of the player.
 *  - audio mode (audio-file episodes only): square cover; a Lottie equalizer sits on it while playing (loading ring while buffering)
 *  - video mode: 9:16 "reel" frame by default or 16:9 (see frameRatio.ts); the real <video> mounts here with tap-to-toggle controls and fullscreen,
 *    otherwise (no file yet) the cover stands in
 * `channel` says what is truly playing: the picture only shows once a real video file is playing.
 */
export default function MediaStage({
  show,
  episode,
  mode,
  channel,
  playing,
  buffering,
  error,
  errorKind,
  locked,
  position,
  duration,
  buffered,
  onToggle,
  onRetry,
  onSeek,
}: {
  show: PlayShow;
  episode: PlayEpisode;
  mode: PlayerMode;
  channel: Channel;
  playing: boolean;
  buffering: boolean;
  error: string | null;
  errorKind: "network" | "media" | null;
  locked: boolean;
  position: number;
  duration: number;
  buffered: number;
  onToggle: () => void;
  onRetry: () => void;
  onSeek: (sec: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const showsVideo = mode === "video" && channel === "video";
  // controls are "awake" after any touch / mouse move / key press and fade away when left alone
  const [active, setActive] = useState(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = () => {
    setActive(true);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setActive(false), HIDE_AFTER_MS);
  };
  const sleep = () => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    setActive(false);
  };
  const [fs, setFs] = useState(false);
  const ratio = useFrameRatio();
  const st = usePlayer();

  // lend the real <video> element to this frame while it is visible
  useEffect(() => {
    if (!showsVideo) return;
    player.attachVideo(host.current);
    return () => player.attachVideo(null);
  }, [showsVideo, episode.number]);

  // Framing: place the real <video> so the detected picture (black bars excluded) fits the frame.
  // "fill" crops to fill; "fit" shows the whole picture, but still fills when the shapes already match.
  const pic = episode.picture;
  const fitMode = episode.videoFit;
  useEffect(() => {
    if (!showsVideo) return;
    const hostEl = host.current;
    if (!hostEl) return;
    const DEFAULT_CSS = DEFAULT_VIDEO_CSS;
    const apply = () => {
      const v = hostEl.querySelector("video");
      const fw = hostEl.clientWidth;
      const fh = hostEl.clientHeight;
      if (!v || !fw || !fh) return;
      v.style.cssText = pictureCss(fw, fh, pic, fitMode);
    };
    const ro = new ResizeObserver(apply);
    ro.observe(hostEl);
    apply();
    return () => {
      ro.disconnect();
      const v = hostEl.querySelector("video");
      if (v) v.style.cssText = DEFAULT_CSS;
    };
  }, [showsVideo, episode.number, pic, fitMode]);

  useEffect(() => {
    const onFs = () => setFs(!!frame.current && document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // wake the controls when the picture appears, play state flips (e.g. Space key) or fullscreen toggles
  useEffect(() => {
    wake();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showsVideo, episode.number, playing, fs]);

  const fullscreen = () => {
    const el = frame.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (typeof el.requestFullscreen === "function") el.requestFullscreen().catch(() => void player.nativeFullscreen());
    else player.nativeFullscreen(); // iPhone Safari
  };

  const controlsOn = (active || buffering) && !error && !locked;
  // hidden controls must not catch taps meant for the picture
  const pe = controlsOn ? "pointer-events-auto" : "pointer-events-none";

  const overlay = locked ? (
    <div className="ts-fade absolute inset-0 z-30 grid place-items-center bg-black/55 p-4">
      <div className="glass-strong max-w-[17rem] p-5 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--surface-2)]">
          <Lock size={20} strokeWidth={1.75} />
        </span>
        <p className="font-display mt-3 text-lg font-semibold leading-snug">This episode is for Premium members</p>
        <p className="mt-1 text-sm text-muted">The rest of {show.title} opens with a plan.</p>
        <Link href="/subscribe" className="btn btn-primary mt-4 w-full">
          See plans
        </Link>
      </div>
    </div>
  ) : error ? (
    <div role="alert" className="ts-fade absolute inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-[var(--r-md)] bg-black/75 p-3 text-sm text-white">
      {errorKind === "network" && <WifiOff size={18} strokeWidth={1.75} className="shrink-0" aria-hidden />}
      <p className="min-w-0 flex-1 leading-snug">{error}</p>
      <button type="button" onClick={onRetry} className="btn btn-ghost !min-h-11 shrink-0 !px-3 text-sm !text-white">
        <RotateCw size={15} /> Retry
      </button>
    </div>
  ) : null;

  if (mode === "video") {
    const reel = ratio === "reel" && !fs;
    return (
      <div
        ref={frame}
        onPointerMove={(e) => e.pointerType === "mouse" && wake()}
        onKeyDown={wake}
        // reel: 9:16, as tall as fits the screen (never wider than the column); wide: 16:9, full width
        style={reel ? { width: "min(100%, calc(min(78dvh, 50rem) * 9 / 16))", aspectRatio: "9 / 16" } : undefined}
        className={`relative mx-auto overflow-hidden rounded-[var(--r-lg)] bg-black shadow-[0_24px_60px_-24px_rgb(0_0_0/0.7)] [&:fullscreen]:rounded-none [&:fullscreen]:shadow-none ${
          ratio === "wide" ? "aspect-video w-full" : ""
        } [&:fullscreen]:aspect-auto [&:fullscreen]:!w-full`}
      >
        {showsVideo ? <div ref={host} className="absolute inset-0 overflow-hidden [&>video]:h-full [&>video]:w-full" /> : <Cover show={show} ratio={ratio === "reel" ? "9 / 16" : "16 / 9"} rounded="rounded-none" className="absolute inset-0 !h-full w-full" eager />}
        {!showsVideo && <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />}

        {showsVideo ? (
          <>
            {/* tap anywhere on the picture: show or hide the controls */}
            <button
              type="button"
              aria-label="Show or hide video controls"
              onClick={() => (controlsOn ? sleep() : wake())}
              className={`absolute inset-0 z-10 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${controlsOn ? "cursor-default" : playing ? "cursor-none" : "cursor-default"}`}
            />
            <div
              onPointerDown={wake}
              onPointerMove={wake}
              className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-300 [transition-timing-function:var(--ease)] ${controlsOn ? "opacity-100" : "opacity-0"}`}
            >
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/30" />
              <button
                type="button"
                aria-label={fs ? "Exit fullscreen" : "Fullscreen"}
                onClick={fullscreen}
                className={`icon-btn glass-pill ${pe} !absolute right-3 top-3 !text-fg`}
              >
                {fs ? <Minimize2 size={18} strokeWidth={1.75} /> : <Maximize2 size={18} strokeWidth={1.75} />}
              </button>
              <button
                type="button"
                aria-label={playing ? "Pause" : "Play"}
                onClick={onToggle}
                className={`glass-pill ${pe} absolute left-1/2 top-1/2 grid h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center text-fg transition-transform duration-200 active:scale-95`}
              >
                {buffering ? (
                  <Lottie name="loading-ring" className="block h-9 w-9 [&>div]:h-full [&>div]:w-full" />
                ) : playing ? (
                  <Pause size={30} fill="currentColor" />
                ) : (
                  <Play size={30} fill="currentColor" className="translate-x-0.5" />
                )}
              </button>
              {fs && (
                // minimal floating controls: a slim seek line, and a few small round buttons under it
                <div className={`${pe} absolute inset-x-0 bottom-0 flex flex-col items-center gap-0.5 px-4 pb-3 sm:px-8 sm:pb-5`}>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Back 10 seconds" onClick={() => player.skip(-10)} className="icon-btn glass-pill !h-10 !min-h-10 !w-10 !min-w-10 !p-0 !text-fg">
                      <RotateCcw size={18} strokeWidth={1.75} />
                    </button>
                    <SpeedMenu rate={st.rate} onChange={player.setRate} iconOnly className="glass-pill !h-10 !min-h-10 !px-3.5 !text-fg" />
                    <button type="button" aria-label="Forward 30 seconds" onClick={() => player.skip(30)} className="icon-btn glass-pill !h-10 !min-h-10 !w-10 !min-w-10 !p-0 !text-fg">
                      <RotateCw size={18} strokeWidth={1.75} />
                    </button>
                    <button type="button" aria-label={st.muted ? "Unmute" : "Mute"} onClick={player.toggleMute} className="icon-btn glass-pill !h-10 !min-h-10 !w-10 !min-w-10 !p-0 !text-fg">
                      {st.muted || st.volume === 0 ? <VolumeX size={18} strokeWidth={1.75} /> : <Volume2 size={18} strokeWidth={1.75} />}
                    </button>
                  </div>
                  <SeekBar compact position={position} duration={duration} onSeek={onSeek} buffered={buffered} />
                </div>
              )}
            </div>
          </>
        ) : (
          !overlay && (
            <button
              type="button"
              aria-label={playing ? "Pause" : "Play"}
              onClick={onToggle}
              className="group absolute inset-0 z-10 grid place-items-center rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <span
                className={`glass-pill grid h-[72px] w-[72px] place-items-center text-fg transition-[opacity,transform] duration-300 [transition-timing-function:var(--ease)] group-active:scale-95 ${
                  playing && !buffering ? "scale-90 opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-visible:opacity-100" : "opacity-100"
                }`}
              >
                {buffering ? <Lottie name="loading-ring" className="block h-9 w-9 [&>div]:h-full [&>div]:w-full" /> : playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="translate-x-0.5" />}
              </span>
            </button>
          )
        )}
        {overlay}
      </div>
    );
  }

  return (
    <div className="mx-auto w-[min(78vw,22rem)] lg:w-[min(100%,clamp(15rem,calc(100dvh-26rem),26rem))]">
      <div className="relative rounded-[var(--r-lg)] shadow-[0_28px_60px_-22px_rgb(0_0_0/0.65)]">
        <Cover show={show} ratio="1 / 1" rounded="rounded-[var(--r-lg)]" eager />
        {!overlay && (
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={onToggle}
            className="absolute inset-0 z-10 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          />
        )}
        {/* state pill: equalizer while playing, ring while buffering, pause mark otherwise */}
        <span className="glass-pill pointer-events-none !absolute bottom-3 left-3 z-20 grid h-10 min-w-10 place-items-center px-2 text-fg" aria-hidden>
          {buffering ? (
            <Lottie name="loading-ring" className="block h-6 w-6 [&>div]:h-full [&>div]:w-full" />
          ) : playing ? (
            <Lottie name="equalizer" className="block h-7 w-7 [&>div]:h-full [&>div]:w-full" />
          ) : (
            <Pause size={16} fill="currentColor" />
          )}
        </span>
        {overlay}
      </div>
    </div>
  );
}
