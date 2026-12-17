"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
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
  original: "original series",
  tv: "video series",
  byte: "short",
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
 *  - "contain" (default): the whole cover stands at the right edge of the hoarding, and on wide screens the preview
 *    clip plays in the panel next to it. Below that width the cover fades into the clip.
 *  - "cover": the picture fills everything beside the words, cropped around the focus point, and fades into the clip.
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
    const beside = contain && window.matchMedia("(min-width: 1280px)").matches;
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
      <div ref={box} className="relative h-full w-full overflow-hidden">
        <Poster show={show} ratio="fill" caption={false} className="!rounded-none" focus={focus} priority={active} />
        {layer}
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-end">
      <div className="relative w-full overflow-hidden xl:aspect-[2/3] xl:w-auto" style={{ height: `${zoom}%` }}>
        <Poster show={show} ratio="fill" caption={false} className="!rounded-none" focus={focus} priority={active} />
      </div>
      {clip && (
        <div ref={box} className="absolute inset-0 overflow-hidden xl:relative xl:inset-auto xl:aspect-[9/16]" style={{ height: `${zoom}%` }}>
          {layer}
        </div>
      )}
    </div>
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
 * Home hero: a painted hoarding. The words sit on flat red, the show's pictures run to the edge beside them
 * (above them on phones). Swipe, arrow keys and buttons navigate; hover, keyboard focus, touch and the pause
 * button hold the timer; reduced-motion users get no autoplay.
 */
export default function HeroCarousel({ shows }: { shows: HeroShow[] }) {
  const n = shows.length;
  const [index, setIndex] = useState(0);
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
      setIndex(((i % n) + n) % n);
    },
    [n],
  );

  if (!n) return null;
  const autoplay = n > 1 && !reduced;
  const running = autoplay && !userPaused && !hover && !focusIn && !touching;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured shows"
      className="on-hoard relative isolate -mt-[var(--topnav-h)] overflow-hidden"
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
      <div aria-live={running ? "off" : "polite"} className="grid">
        {shows.map((s, i) => {
          const active = i === index;
          const rise = active ? "ts-rise" : "";
          return (
            <div
              key={s.slug}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}`}
              inert={!active}
              className="relative flex flex-col transition-opacity duration-500 ease-[var(--ease)] [grid-area:1/1] md:min-h-[38rem] md:justify-center xl:h-[min(calc(100dvh-2.75rem),calc(46vw+1rem),836px)]"
              style={{ opacity: active ? 1 : 0 }}
            >
              <div className={`relative h-[calc(100vw+3.5rem)] w-full md:absolute md:h-auto md:inset-y-0 md:right-0 md:w-[44%] ${s.heroFit === "cover" ? "xl:w-[56%]" : "xl:w-auto"}`}>
                <HeroMedia show={s} active={active} near={i === (index + 1) % n} running={running || (active && !autoplay)} reduced={reduced} />
              </div>

              <div className="relative mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 md:pb-12 md:pt-[calc(var(--topnav-h)+2rem)] lg:px-10">
                <div className="md:w-[50%] xl:w-[38%]">
                  <h2 className={`text-[clamp(2.75rem,6.2vw,6rem)] leading-[0.98] ${rise}`}>{s.title}</h2>
                  <p className={`mt-4 line-clamp-3 max-w-[46ch] text-[1.0625rem] leading-relaxed md:mt-6 ${rise}`} style={{ animationDelay: "60ms" }}>
                    {s.description}
                  </p>
                  <div className={`mt-6 flex flex-wrap gap-3 md:mt-8 ${rise}`} style={{ animationDelay: "120ms" }}>
                    <Link href={`/show/${s.slug}?autoplay=1`} className="btn btn-primary !min-h-13 !px-6">
                      <Play size={18} fill="currentColor" strokeWidth={0} aria-hidden />
                      Watch now
                    </Link>
                    <Link href={`/show/${s.slug}`} className="btn btn-ghost !min-h-13 !px-6">
                      Details
                    </Link>
                  </div>
                  <p className={`mt-6 text-[15px] tabular-nums text-muted max-md:hidden ${rise}`} style={{ animationDelay: "160ms" }}>
                    {s.language} {KIND_LABEL[s.kind]}, {s.episodes} {s.episodes === 1 ? "episode" : "episodes"}, rated {s.rating.toFixed(1)}
                    {s.plays > 0 && `, ${formatCount(s.plays)} plays`}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {n > 1 && (
        <div className="bg-hoard-deep">
          <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:px-6 lg:px-10">
            <div role="tablist" aria-label="Choose slide" className="flex flex-1 md:max-w-md">
              {shows.map((s, i) => (
                <button key={s.slug} type="button" role="tab" aria-selected={i === index} aria-label={`Show ${i + 1}: ${s.title}`} onClick={() => go(i)} className="flex h-11 flex-1 items-center px-1">
                  <span className="relative block h-1 w-full overflow-hidden bg-cream/30">
                    {i < index ? (
                      <span className="absolute inset-0 bg-cream" />
                    ) : i === index ? (
                      <span
                        key={index}
                        className={`absolute inset-0 bg-cream ${autoplay ? "ts-progress" : ""}`}
                        style={{ ["--dur" as string]: `${shows[index].previewUrl && !reduced ? VIDEO_SLIDE : INTERVAL}ms`, animationPlayState: running ? "running" : "paused" }}
                        onAnimationEnd={() => go(index + 1)}
                      />
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
            {autoplay && (
              <button type="button" onClick={() => setUserPaused((p) => !p)} aria-label={userPaused ? "Resume slideshow" : "Pause slideshow"} className="icon-btn">
                {userPaused ? <Play size={17} fill="currentColor" strokeWidth={0} /> : <Pause size={17} fill="currentColor" strokeWidth={0} />}
              </button>
            )}
            <div className="ml-auto hidden md:flex">
              <button type="button" onClick={() => go(index - 1)} aria-label="Previous show" className="icon-btn">
                <ChevronLeft size={22} />
              </button>
              <button type="button" onClick={() => go(index + 1)} aria-label="Next show" className="icon-btn">
                <ChevronRight size={22} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
