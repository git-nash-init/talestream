"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play, Star } from "lucide-react";
import Poster from "./Poster";
import { pictureCss, type Picture } from "./Player/framing";
import BrowseStyles from "./SeeAll/BrowseStyles";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

const INTERVAL = 7000;
/** A slide with a preview clip lasts as long as the clip: image first, then a slow fade into the video. */
const VIDEO_SLIDE = 8000;
const IMAGE_FIRST_MS = 2500;
const FADE_MS = 1600;
const KIND_LABEL: Record<Show["kind"], string> = {
  original: "Original series",
  audiobook: "Audiobook",
  tv: "TV series",
  byte: "Bytes",
};

type HeroShow = Show & {
  coverUrl?: string | null;
  previewUrl?: string | null;
  previewPicture?: Picture | null;
  heroFocusX?: number;
  heroFocusY?: number;
  heroFit?: "contain" | "cover";
  heroZoom?: number;
};

/**
 * The pictures of one slide. Two looks, chosen per show in the admin:
 *  - "contain" (default): on wide screens the whole cover stands to the right of the words, with the preview clip
 *    playing in its own frame next to it. On phones the cover fills the banner and fades into the clip.
 *  - "cover": the cover fills the whole banner, cropped around the focus point, and fades into the clip.
 */
function HeroMedia({ show, active, near, running, reduced }: { show: HeroShow; active: boolean; near: boolean; running: boolean; reduced: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(false);
  const [failed, setFailed] = useState(false);
  const clip = show.previewUrl && !reduced && !failed ? show.previewUrl : null;
  const contain = show.heroFit !== "cover" && !!show.coverUrl;
  // the focus point only says which part of a cropped cover must stay in view
  const focus = contain ? { x: 50, y: 30 } : { x: show.heroFocusX ?? 75, y: show.heroFocusY ?? 40 };
  const zoom = Math.min(100, Math.max(50, show.heroZoom ?? 100));
  const picture = show.previewPicture ?? null;

  // frame the clip so its real picture (black bars excluded) fills the stage
  useEffect(() => {
    const v = video.current;
    const b = box.current;
    if (!clip || !v || !b) return;
    const apply = () => {
      const fw = b.clientWidth;
      const fh = b.clientHeight;
      if (fw && fh) v.style.cssText = pictureCss(fw, fh, picture, "fill");
    };
    const ro = new ResizeObserver(apply);
    ro.observe(b);
    apply();
    return () => ro.disconnect();
  }, [clip, picture]);

  // start the clip from 0 each time the slide becomes active. Where it covers the cover, the cover gets its moment first.
  useEffect(() => {
    const v = video.current;
    if (!active || !clip || !v) return;
    try {
      v.currentTime = 0;
    } catch {
      /* not seekable yet: it starts from 0 anyway */
    }
    const beside = contain && window.matchMedia("(min-width: 1024px)").matches;
    const t = setTimeout(() => setReveal(true), beside ? 0 : IMAGE_FIRST_MS);
    return () => {
      clearTimeout(t);
      setReveal(false);
      v.pause();
    };
  }, [active, clip, contain]);

  // hold the clip while the carousel is held (hover, touch, pause button)
  useEffect(() => {
    const v = video.current;
    if (!v || !active || !clip) return;
    if (running) void v.play().catch(() => setFailed(true));
    else v.pause();
  }, [active, clip, running]);

  const layer = clip && <ClipLayer video={video} clip={clip} active={active} near={near} reveal={reveal} onError={() => setFailed(true)} />;

  if (!contain) {
    return (
      <div ref={box} className="absolute inset-0">
        <Poster show={show} ratio="fill" caption={false} className="!rounded-none" focus={focus} />
        {layer}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-bg via-bg/70 to-transparent max-md:hidden" />
      </div>
    );
  }

  return (
    <>
      {/* a faint wash of the cover's own colours, kept off the words */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={show.coverUrl!} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl max-md:hidden" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-bg from-30% via-bg/80 to-bg/30 max-md:hidden" />
      <div className="absolute inset-0 md:bottom-16 md:top-[calc(var(--topnav-h,4rem)+2.5rem)]">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-end gap-4 md:px-6 lg:px-10">
          <div className="max-md:absolute max-md:inset-0 md:max-lg:!h-auto md:max-lg:w-[44%] md:relative md:aspect-[2/3] md:overflow-hidden md:rounded-[var(--r-md)] md:shadow-[0_24px_48px_-24px_rgb(0_0_0/0.6)]" style={{ height: `${zoom}%` }}>
            <Poster show={show} ratio="fill" caption={false} className="!rounded-none" focus={focus} />
          </div>
          {clip && (
            <div
              ref={box}
              className="max-md:absolute max-md:inset-0 md:hidden lg:relative lg:block lg:aspect-[9/16] lg:overflow-hidden lg:rounded-[var(--r-md)] lg:bg-surface lg:shadow-[0_24px_48px_-24px_rgb(0_0_0/0.6)]"
              style={{ height: `${zoom}%` }}
            >
              {layer}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function ClipLayer({
  video,
  clip,
  active,
  near,
  reveal,
  onError,
}: {
  video: React.RefObject<HTMLVideoElement | null>;
  clip: string;
  active: boolean;
  near: boolean;
  reveal: boolean;
  onError: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: reveal ? 1 : 0, transition: `opacity ${FADE_MS}ms ease-in-out` }}>
      <video
        ref={video}
        src={clip}
        muted
        playsInline
        disablePictureInPicture
        preload={active || near ? "auto" : "none"}
        aria-hidden
        tabIndex={-1}
        onError={onError}
        className="pointer-events-none absolute"
      />
    </div>
  );
}

/**
 * Home hero: the words on the left on clear space, the show's pictures on the right. On phones the picture
 * fills the banner and the words sit in a panel at its foot. It slides under the sticky nav.
 * Swipe, arrow keys and buttons navigate; hover, keyboard focus, touch and the pause button hold the timer;
 * reduced-motion users get no autoplay and no drift.
 */
export default function HeroCarousel({ shows }: { shows: HeroShow[] }) {
  const n = shows.length;
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState(-1);
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const [touching, setTouching] = useState(false);
  const [reduced, setReduced] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const go = useCallback(
    (i: number) => {
      if (!n) return;
      setPrev(index);
      setIndex(((i % n) + n) % n);
    },
    [n, index],
  );

  if (!n) return null;
  const autoplay = n > 1 && !reduced;
  const running = autoplay && !userPaused && !hover && !focusIn && !touching;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured shows"
      className="relative isolate -mt-[var(--topnav-h,4rem)] overflow-hidden"
      style={{ touchAction: "pan-y" }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={(e) => setFocusIn(e.target.matches(":focus-visible"))}
      onBlur={() => setFocusIn(false)}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        setTouching(true);
      }}
      onTouchCancel={() => {
        touch.current = null;
        setTouching(false);
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        setTouching(false);
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(index - 1);
        if (e.key === "ArrowRight") go(index + 1);
      }}
    >
      <BrowseStyles />
      <div className="relative h-[min(82dvh,760px)] min-h-[34rem] w-full md:min-h-[32rem]">
        <div aria-live={running ? "off" : "polite"} className="absolute inset-0">
          {shows.map((s, i) => {
            const active = i === index;
            const drifting = active || i === prev;
            return (
              <div
                key={s.slug}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${n}`}
                inert={!active}
                className="absolute inset-0 transition-opacity duration-700 ease-[var(--ease)]"
                style={{ opacity: active ? 1 : 0 }}
              >
                <div className={`absolute inset-0 ${drifting && s.heroFit === "cover" ? "ts-kb" : ""}`} style={{ transformOrigin: "62% 40%" }}>
                  <HeroMedia show={s} active={active} near={i === (index + 1) % n} running={running || (active && !autoplay)} reduced={reduced} />
                </div>
                <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-bg via-bg/60 to-transparent md:h-16 md:via-transparent" />

                <div className={`relative mx-auto pointer-events-none flex h-full max-w-[1600px] items-end px-4 ${n > 1 ? "pb-[4.75rem]" : "pb-4"} sm:px-6 md:items-center md:pb-16 md:pt-[calc(var(--topnav-h,4rem)+2.5rem)] lg:px-10`}>
                  <div className="hero-words pointer-events-auto w-full p-5 sm:p-7 md:max-w-[50%] md:p-0 lg:max-w-[26rem] xl:max-w-[36rem]">
                    <p className={`text-[13px] text-muted ${active ? "ts-rise" : ""}`}>
                      {KIND_LABEL[s.kind]} <span aria-hidden>/</span> {s.language} <span aria-hidden>/</span> {s.genres.slice(0, 2).join(", ")}
                    </p>
                    <h2
                      className={`font-display mt-2 text-[clamp(2.25rem,5vw,4.5rem)] font-medium leading-[1.02] tracking-[-0.03em] ${active ? "ts-rise" : ""}`}
                      style={{ animationDelay: "70ms" }}
                    >
                      {s.title}
                    </h2>
                    <p
                      className={`mt-3 line-clamp-3 max-w-[52ch] text-[15px] leading-relaxed text-fg/80 sm:text-base ${active ? "ts-rise" : ""}`}
                      style={{ animationDelay: "130ms" }}
                    >
                      {s.description}
                    </p>
                    <p
                      className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums text-muted ${active ? "ts-rise" : ""}`}
                      style={{ animationDelay: "180ms" }}
                    >
                      <span className="inline-flex items-center gap-1.5 text-fg">
                        <Star size={13} aria-hidden /> {s.rating.toFixed(1)}
                      </span>
                      <span>
                        {s.episodes} {s.episodes === 1 ? "episode" : "episodes"}
                      </span>
                      {s.plays > 0 && <span>{formatCount(s.plays)} plays</span>}
                    </p>
                    <div className={`mt-5 flex gap-3 ${active ? "ts-rise" : ""}`} style={{ animationDelay: "240ms" }}>
                      <Link href={`/show/${s.slug}?autoplay=1`} className="btn btn-primary">
                        <Play size={17} fill="currentColor" strokeWidth={0} aria-hidden />
                        {s.kind === "tv" || s.kind === "byte" ? "Watch now" : "Start listening"}
                      </Link>
                      <Link href={`/show/${s.slug}`} className="btn btn-ghost">
                        Details
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {n > 1 && (
          <div className="absolute inset-x-0 bottom-0 z-20">
            <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-4 pb-3 sm:px-6 md:pb-8 lg:px-10">
              <div role="tablist" aria-label="Choose slide" className="flex flex-1 md:max-w-sm md:flex-none md:basis-96">
                {shows.map((s, i) => (
                  <button
                    key={s.slug}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    aria-label={`Show ${i + 1}: ${s.title}`}
                    onClick={() => go(i)}
                    className="flex h-11 flex-1 items-center px-[3px]"
                  >
                    <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-fg/20">
                      {i < index ? (
                        <span className="absolute inset-0 bg-fg/70" />
                      ) : i === index ? (
                        <span
                          key={index}
                          className={`absolute inset-0 bg-fg ${autoplay ? "ts-progress" : ""}`}
                          style={{ ["--dur" as string]: `${shows[index].previewUrl && !reduced ? VIDEO_SLIDE : INTERVAL}ms`, animationPlayState: running ? "running" : "paused" }}
                          onAnimationEnd={() => go(index + 1)}
                        />
                      ) : null}
                    </span>
                  </button>
                ))}
              </div>
              {autoplay && (
                <button
                  type="button"
                  onClick={() => setUserPaused((p) => !p)}
                  aria-label={userPaused ? "Resume slideshow" : "Pause slideshow"}
                  className="icon-btn glass-pill"
                >
                  {userPaused ? <Play size={16} fill="currentColor" strokeWidth={0} /> : <Pause size={16} fill="currentColor" strokeWidth={0} />}
                </button>
              )}
              <div className="ml-auto hidden gap-2 md:flex">
                <button type="button" onClick={() => go(index - 1)} aria-label="Previous show" className="icon-btn glass-pill">
                  <ChevronLeft size={20} />
                </button>
                <button type="button" onClick={() => go(index + 1)} aria-label="Next show" className="icon-btn glass-pill">
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
