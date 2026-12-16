"use client";
import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Headphones, Pause, Play, RectangleHorizontal, RectangleVertical, RotateCcw, RotateCw, SkipBack, SkipForward, Star } from "lucide-react";
import EpisodeGrid from "../EpisodeGrid";
import Lottie from "./SafeLottie";
import { formatCount } from "@/lib/data";
import { getProgress } from "@/lib/progress";
import type { ShowDTO } from "@/lib/db/types";
import ActionRow from "./ActionRow";
import { coverBackground } from "./Cover";
import MediaStage from "./MediaStage";
import { setFrameRatio, useFrameRatio, type FrameRatio } from "./frameRatio";
import PlayerStyles from "./PlayerStyles";
import SeekBar from "./SeekBar";
import SpeedMenu from "./SpeedMenu";
import Synopsis from "./Synopsis";
import VolumeControl from "./VolumeControl";
import { player, usePlayer } from "./store";
import { isLocked, toPlayShow, type PlayEpisode } from "./types";

const ctrl = "icon-btn disabled:pointer-events-none disabled:opacity-40";

/**
 * The watch screen. Phones: stage on top, then a glass controls sheet, then the episode list.
 * Desktop: stage + controls on the left, a glass episode panel on the right.
 * `episodeParam` null means "resume where the listener left off, else the first episode".
 */
export default function WatchView({ show, episodes, episodeParam }: { show: ShowDTO; episodes: PlayEpisode[]; episodeParam: number | null }) {
  const router = useRouter();
  const s = usePlayer();
  const ratio = useFrameRatio();
  const playShow = useMemo(() => toPlayShow(show), [show]);
  const isThisShow = s.show?.slug === show.slug;
  const ep = isThisShow ? s.episode : null;
  const waitingViewer = !!ep && !ep.isFree && !s.viewerReady;
  const locked = !!ep && isLocked(ep, s.subscriber) && s.viewerReady;
  const idx = ep ? episodes.findIndex((e) => e.number === ep.number) : -1;
  const href = (n: number) => `/watch/${show.slug}?episode=${n}`;

  // URL -> store: load the requested episode if it isn't already the active one.
  useEffect(() => {
    if (!episodes.length) return;
    const has = (n: number | null | undefined): n is number => !!n && episodes.some((e) => e.number === n);
    const saved = getProgress(show.slug)?.episode;
    const target = has(episodeParam) ? episodeParam : has(saved) ? saved : episodes[0].number;
    const cur = player.get();
    if (cur.show?.slug !== show.slug || cur.episode?.number !== target) {
      player.load(playShow, episodes, target, { autoplay: true });
    } else if (!cur.playing && cur.position < cur.duration) {
      player.play();
    }
    if (episodeParam === null || !has(episodeParam)) router.replace(href(target), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show.slug, episodeParam]);

  // store -> URL: auto-advance / next / prev update the address bar.
  const activeNumber = ep?.number;
  useEffect(() => {
    if (activeNumber && episodeParam !== null && activeNumber !== episodeParam) router.replace(href(activeNumber), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNumber]);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : document.body;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=slider], [role=menu]")) return;
      const k = e.key;
      if (k === " " || k === "k") {
        if (t.closest("button, a")) return; // let the focused control handle its own activation
        player.toggle();
      } else if (k === "ArrowLeft") player.skip(-10);
      else if (k === "ArrowRight") player.skip(30);
      else if (k === "ArrowUp") player.setVolume(player.get().volume + 0.1);
      else if (k === "ArrowDown") player.setVolume(player.get().volume - 0.1);
      else if (k === "m" || k === "M") player.toggleMute();
      else if (k === "N") player.next();
      else if (k === "P") player.prev();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!episodes.length) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
        <Lottie name="empty-headphones" className="block h-36 w-36 [&>div]:h-full [&>div]:w-full" />
        <h1 className="font-display mt-4 text-3xl font-semibold">Episodes are on the way</h1>
        <p className="mt-2 text-muted">{show.title} doesn&apos;t have anything to play yet. Check back soon.</p>
        <Link href={`/show/${show.slug}`} className="btn btn-ghost mt-6">
          Back to the show
        </Link>
      </div>
    );
  }

  const disabled = !ep || locked || waitingViewer;
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < episodes.length - 1;

  return (
    <div className="relative isolate">
      <PlayerStyles />
      {/* backdrop: the cover, blurred and faded into the page, so the glass has colour to sit on */}
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[78dvh] overflow-hidden">
        {show.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={show.coverUrl} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-55 blur-3xl" />
        ) : (
          <div className="absolute inset-0 scale-110 opacity-60 blur-2xl" style={{ background: coverBackground(show.hue) }} />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-bg/10 via-bg/55 to-bg" />
      </div>

      <div className="mx-auto max-w-[1400px] px-4 pb-10 pt-3 md:px-8">
        <div className="mb-3 flex items-center justify-between gap-3 lg:mb-5">
          <Link href={`/show/${show.slug}`} className="btn btn-ghost !min-h-11 min-w-0 !gap-1 !px-3 text-sm">
            <ChevronLeft size={18} strokeWidth={1.75} className="shrink-0" />
            <span className="max-w-[48vw] truncate sm:max-w-xs">{show.title}</span>
          </Link>
          {s.mode === "video" && <RatioToggle ratio={ratio} onChange={setFrameRatio} />}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="min-w-0">
            {/* stage */}
            <div className="py-1 lg:py-2">
              {ep ? (
                <MediaStage
                  show={playShow}
                  episode={ep}
                  mode={s.mode}
                  channel={s.channel}
                  playing={s.playing}
                  buffering={s.buffering || waitingViewer}
                  error={s.error}
                  errorKind={s.errorKind}
                  locked={locked}
                  position={s.position}
                  duration={s.duration}
                  buffered={s.bufferedEnd}
                  onToggle={player.toggle}
                  onRetry={player.retry}
                  onSeek={player.seek}
                />
              ) : (
                <div className={`skeleton mx-auto ${s.mode === "video" ? (ratio === "reel" ? "aspect-[9/16] w-[min(100%,calc(min(78dvh,50rem)*9/16))] !rounded-[var(--r-lg)]" : "aspect-video w-full !rounded-[var(--r-lg)]") : "aspect-square w-[min(78vw,22rem)] !rounded-[var(--r-lg)] lg:w-[min(100%,26rem)]"}`} />
              )}
            </div>

            {/* controls sheet */}
            <div className="glass-strong mt-5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="font-display text-[clamp(1.4rem,3.2vw,2rem)] font-semibold leading-[1.15]">{show.title}</h1>
                  <p className="mt-1 truncate text-[15px] text-muted">
                    {ep ? (
                      <>
                        Episode {ep.number} of {episodes.length}
                        <span aria-hidden> · </span>
                        {ep.title}
                      </>
                    ) : (
                      <span className="skeleton inline-block h-4 w-40 align-middle" />
                    )}
                  </p>
                </div>
                <p className="hidden shrink-0 items-center gap-3 pt-1.5 text-[13px] tabular-nums text-muted sm:flex">
                  <span className="flex items-center gap-1"><Star size={14} strokeWidth={1.75} />{show.rating}</span>
                  <span className="flex items-center gap-1"><Headphones size={14} strokeWidth={1.75} />{formatCount(show.plays)}</span>
                </p>
              </div>

              <div className="mt-3">
                <SeekBar position={s.position} duration={ep ? s.duration : 0} onSeek={player.seek} disabled={disabled} buffered={s.bufferedEnd} />
              </div>

              <div className="mt-1 flex items-center justify-between gap-1 sm:justify-center sm:gap-5">
                <button type="button" aria-label="Previous episode (Shift+P)" onClick={player.prev} disabled={!ep || (!hasPrev && s.position < 5)} className={`${ctrl} !min-h-12 !min-w-12`}>
                  <SkipBack size={24} strokeWidth={1.75} />
                </button>
                <button type="button" aria-label="Back 10 seconds (Left arrow)" onClick={() => player.skip(-10)} disabled={disabled} className={`${ctrl} relative !min-h-14 !min-w-14`}>
                  <RotateCcw size={30} strokeWidth={1.5} />
                  <span className="absolute pt-px text-[11px] font-semibold tabular-nums">10</span>
                </button>
                <button
                  type="button"
                  aria-label={s.playing ? "Pause (Space)" : "Play (Space)"}
                  onClick={player.toggle}
                  disabled={disabled}
                  className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full bg-accent text-[var(--accent-ink)] shadow-[0_10px_24px_-10px_rgb(var(--tint-a)/0.8),inset_0_1px_0_rgb(255_255_255/0.3)] transition-[transform,background-color] duration-200 active:scale-95 disabled:opacity-40 [@media(hover:hover)]:hover:bg-[var(--accent-hover)]"
                >
                  {s.buffering || waitingViewer ? (
                    <Lottie name="loading-ring" className="block h-9 w-9 [&>div]:h-full [&>div]:w-full" />
                  ) : s.playing ? (
                    <Pause size={30} fill="currentColor" />
                  ) : (
                    <Play size={30} fill="currentColor" className="translate-x-0.5" />
                  )}
                </button>
                <button type="button" aria-label="Forward 30 seconds (Right arrow)" onClick={() => player.skip(30)} disabled={disabled} className={`${ctrl} relative !min-h-14 !min-w-14`}>
                  <RotateCw size={30} strokeWidth={1.5} />
                  <span className="absolute pt-px text-[11px] font-semibold tabular-nums">30</span>
                </button>
                <button type="button" aria-label="Next episode (Shift+N)" onClick={player.next} disabled={!ep || !hasNext} className={`${ctrl} !min-h-12 !min-w-12`}>
                  <SkipForward size={24} strokeWidth={1.75} />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <VolumeControl volume={s.volume} muted={s.muted} onVolume={player.setVolume} onToggleMute={player.toggleMute} />

                <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 text-sm text-muted">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={s.autoAdvance}
                    aria-label="Auto-play next episode"
                    onClick={() => player.setAutoAdvance(!s.autoAdvance)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${s.autoAdvance ? "bg-accent" : "bg-fg/20"}`}
                  >
                    <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-[var(--bg-solid)] shadow transition-transform duration-200 ${s.autoAdvance ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                  <span className="hidden sm:inline">Auto-play next</span>
                </label>
                <SpeedMenu rate={s.rate} onChange={player.setRate} />
              </div>

              {s.blockedByPaywall && isThisShow && (
                <p className="fade-up mt-2 rounded-[var(--r-sm)] bg-[var(--surface)] px-3 py-2.5 text-center text-sm text-muted">
                  The next episode is on Premium.{" "}
                  <Link href="/subscribe" className="font-semibold text-fg underline decoration-fg/30 underline-offset-4">
                    See plans
                  </Link>
                </p>
              )}

              <ActionRow show={show} episode={ep?.number} fill className="mt-3" />
            </div>

            <Synopsis text={show.description} className="mt-5 px-1" />
            <p className="mt-3 hidden px-1 text-[13px] text-muted lg:block">Space play or pause · Left 10s back · Right 30s forward · Up and Down volume · M mute · Shift+N next · Shift+P previous</p>
          </div>

          <aside className="glass min-w-0 p-3 sm:p-4 lg:!sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto">
            <h2 className="font-display mb-2 px-1.5 text-xl font-semibold">
              Episodes <span className="text-base font-normal text-muted tabular-nums">{episodes.length}</span>
            </h2>
            <EpisodeGrid show={show} episodes={episodes} current={ep?.number} playing={s.playing} onSelect={(e) => player.load(playShow, episodes, e.number, { autoplay: true, startAt: 0 })} />
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Two small icon buttons: Reel (9:16) or Wide (16:9) picture frame. */
function RatioToggle({ ratio, onChange }: { ratio: FrameRatio; onChange: (r: FrameRatio) => void }) {
  const opts: { r: FrameRatio; label: string; Icon: typeof RectangleVertical }[] = [
    { r: "reel", label: "Reel shape (9:16)", Icon: RectangleVertical },
    { r: "wide", label: "Wide shape (16:9)", Icon: RectangleHorizontal },
  ];
  return (
    <div role="radiogroup" aria-label="Video shape" className="glass-pill flex shrink-0 items-center gap-0.5 p-1">
      {opts.map(({ r, label, Icon }) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={ratio === r}
          aria-label={label}
          title={label}
          onClick={() => onChange(r)}
          className={`grid h-9 w-9 place-items-center rounded-full transition-colors duration-200 ${
            ratio === r ? "bg-[var(--surface-2)] text-fg" : "text-muted [@media(hover:hover)]:hover:text-fg"
          }`}
        >
          <Icon size={17} strokeWidth={1.75} />
        </button>
      ))}
    </div>
  );
}
