"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Heart, Pause, Play, Plus, Share2, Volume2, VolumeX } from "lucide-react";
import Poster from "./Poster";
import Lottie from "./SeeAll/SafeLottie";
import BrowseStyles from "./SeeAll/BrowseStyles";
import { formatCount, formatTime } from "@/lib/data";
import type { Show } from "@/lib/types";

type FeedShow = Show & { coverUrl?: string | null };

interface Clip {
  id: string;
  show: FeedShow;
  part: number;
  durationSec: number;
  likes: number;
}

/** Turns shows into short clips, interleaved so neighbouring cards differ. */
function buildClips(shows: FeedShow[], perShow: number): Clip[] {
  const clips: Clip[] = [];
  for (let part = 1; part <= perShow; part++) {
    for (const show of shows) {
      const seed = show.hue * 7 + part * 131;
      clips.push({
        id: `${show.slug}-${part}`,
        show,
        part,
        durationSec: show.kind === "byte" ? 20 + (seed % 25) : 30 + (seed % 40),
        likes: 800 + ((seed * 977) % 90_000),
      });
    }
  }
  return clips;
}

/** dark glass for controls that sit on top of the artwork (always white text there) */
const OVER_ART = "border border-white/20 bg-black/40 text-white backdrop-blur-md";

function Card({
  clip,
  active,
  muted,
  liked,
  followed,
  onLike,
  onFollow,
  onMute,
}: {
  clip: Clip;
  active: boolean;
  muted: boolean;
  liked: boolean;
  followed: boolean;
  onLike: () => void;
  onFollow: () => void;
  onMute: () => void;
}) {
  const { show } = clip;
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [burst, setBurst] = useState(0);
  const [flash, setFlash] = useState(0);
  const [toast, setToast] = useState("");
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);

  const playing = active && !paused;

  // simulated playback: advance progress while this card is the visible, unpaused one
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setProgress((p) => {
        const n = p + dt / clip.durationSec;
        return n >= 1 ? 0 : n; // loop like a short video
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, clip.durationSec]);

  // restart when the card scrolls out of view
  useEffect(() => {
    if (!active) {
      setProgress(0);
      setPaused(false);
    }
  }, [active]);

  const like = () => {
    if (!liked) onLike();
    setBurst((b) => b + 1);
  };

  const onFrameClick = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      // double tap: like with a burst
      if (tapTimer.current) clearTimeout(tapTimer.current);
      lastTap.current = 0;
      like();
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => {
      setPaused((p) => !p);
      setFlash((f) => f + 1);
    }, 260);
  };

  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
    },
    [],
  );

  const share = async () => {
    const url = `${window.location.origin}/show/${show.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: show.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast("Could not share");
    }
    setTimeout(() => setToast(""), 1600);
  };

  const elapsed = progress * clip.durationSec;
  const status = paused ? "Paused" : !active ? "Up next" : muted ? "Muted" : "Playing";

  return (
    <section data-clip className="flex h-full snap-start snap-always items-center justify-center py-2">
      <div
        className="relative h-full max-w-full overflow-hidden rounded-[var(--r-lg)] border border-border shadow-[0_24px_60px_-28px_rgb(0_0_0/0.7)]"
        style={{ aspectRatio: "9 / 16", backgroundColor: "var(--bg-solid)" }}
      >
        {/* artwork + tap target */}
        <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={onFrameClick} className="absolute inset-0 block cursor-pointer">
          <span
            className="ts-kb absolute inset-0 block"
            style={{ animationIterationCount: "infinite", animationDirection: "alternate", animationDuration: "22s", animationPlayState: playing ? "running" : "paused" }}
          >
            <Poster show={show} ratio="9/16" caption={false} className="!absolute inset-0 !rounded-none" />
          </span>
        </button>

        {/* legibility scrim for the caption */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

        {/* tap feedback */}
        {flash > 0 && (
          <span
            key={flash}
            aria-hidden
            className={`ts-flash pointer-events-none absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full ${OVER_ART}`}
          >
            {paused ? <Pause size={34} fill="currentColor" strokeWidth={0} /> : <Play size={34} fill="currentColor" strokeWidth={0} />}
          </span>
        )}
        {paused && active && (
          <span aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full ${OVER_ART}`}>
            <Play size={28} fill="currentColor" strokeWidth={0} />
          </span>
        )}

        {/* heart burst (double tap or like) */}
        {burst > 0 && (
          <span key={burst} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Lottie name="heart-burst" loop={false} className="block size-52" />
          </span>
        )}

        {/* status + mute */}
        <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between">
          <div className={`pointer-events-none flex h-9 items-center gap-2 rounded-full px-3 text-xs font-medium ${OVER_ART}`}>
            {playing && !muted ? <Lottie name="equalizer" className="block size-4" /> : paused ? <Pause size={13} aria-hidden /> : <VolumeX size={13} aria-hidden />}
            <span aria-live="polite">{status}</span>
          </div>
          <button type="button" aria-label={muted ? "Unmute" : "Mute"} aria-pressed={!muted} onClick={onMute} className={`icon-btn ${OVER_ART} !text-white hover:!bg-black/55`}>
            {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
        </div>

        {/* action rail */}
        <div className="absolute bottom-24 right-3 z-10 flex flex-col items-center gap-3.5 text-white">
          <div className="relative mb-2">
            <Link
              href={`/show/${show.slug}`}
              aria-label={`Open ${show.title}`}
              className="block size-12 overflow-hidden rounded-full border-2 border-white/90 transition-transform active:scale-95 [@media(hover:hover)]:hover:scale-105"
            >
              <Poster show={show} ratio="1/1" caption={false} className="h-full w-full !rounded-none" />
            </Link>
            <button
              type="button"
              aria-label={followed ? `Unfollow ${show.title}` : `Follow ${show.title}`}
              aria-pressed={followed}
              onClick={onFollow}
              className={`absolute -bottom-2 left-1/2 grid size-6 -translate-x-1/2 place-items-center rounded-full transition-colors duration-200 active:scale-90 ${
                followed ? "bg-white text-black" : "bg-accent text-accent-ink"
              }`}
            >
              {followed ? <Check size={13} strokeWidth={3} /> : <Plus size={13} strokeWidth={3} />}
            </button>
          </div>

          <button
            type="button"
            aria-label={liked ? "Unlike" : "Like"}
            aria-pressed={liked}
            onClick={() => (liked ? onLike() : like())}
            className="group flex flex-col items-center gap-1 text-xs font-medium tabular-nums"
          >
            <span className={`grid size-12 place-items-center rounded-full transition-transform duration-150 group-active:scale-90 ${OVER_ART}`}>
              <Heart key={liked ? "on" : "off"} size={22} fill={liked ? "currentColor" : "none"} className={liked ? "ts-like-pop text-accent" : ""} />
            </span>
            {formatCount(clip.likes + (liked ? 1 : 0))}
          </button>

          <button type="button" aria-label="Share" onClick={share} className="group flex flex-col items-center gap-1 text-xs font-medium">
            <span className={`grid size-12 place-items-center rounded-full transition-transform duration-150 group-active:scale-90 ${OVER_ART}`}>
              <Share2 size={20} />
            </span>
            Share
          </button>
        </div>

        {/* caption */}
        <div className="absolute inset-x-0 bottom-0 z-10 p-4 pr-[4.75rem] text-white">
          <p className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium">
            {show.kind === "byte" ? "Byte" : "TV"} <span aria-hidden className="opacity-50">/</span> Part {clip.part}
          </p>
          <Link href={`/show/${show.slug}`} className="font-display block text-[1.35rem] font-medium leading-[1.1] tracking-[-0.02em]">
            {show.title}
          </Link>
          <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-white/80">{show.description}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-2 text-xs text-white/65">
            {show.genres.map((g) => (
              <span key={g}>#{g.replace(/\s+/g, "")}</span>
            ))}
          </p>
          <div className="mt-3 flex items-center gap-2 text-[11px] tabular-nums text-white/75">
            <span>{formatTime(elapsed)}</span>
            <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
            </div>
            <span>{formatTime(clip.durationSec)}</span>
          </div>
        </div>

        {toast && (
          <div role="status" className={`fade-up absolute left-1/2 top-16 -translate-x-1/2 rounded-full px-4 py-1.5 text-sm font-medium ${OVER_ART}`}>
            {toast}
          </div>
        )}
      </div>
    </section>
  );
}

/** Full-height snap-scrolling short-video feed (shared by /tv and /bytes). */
export default function VerticalFeed({
  shows,
  title,
  clipsPerShow = 3,
}: {
  shows: FeedShow[];
  title: string;
  clipsPerShow?: number;
}) {
  const clips = useMemo(() => buildClips(shows, clipsPerShow), [shows, clipsPerShow]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(clips[0]?.id ?? null);
  const [muted, setMuted] = useState(true);
  const [likes, setLikes] = useState<Set<string>>(new Set());
  const [follows, setFollows] = useState<Set<string>>(new Set());

  // the card that is >=60% visible is the one that "autoplays"
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-clip]"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = cards.indexOf(e.target as HTMLElement);
            if (idx >= 0) setActiveId(clips[idx]?.id ?? null);
          }
        }
      },
      { root, threshold: 0.6 },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [clips]);

  const toggle = useCallback((set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      el.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * el.clientHeight, behavior: "smooth" });
    } else if (e.key.toLowerCase() === "m") {
      setMuted((m) => !m);
    }
  };

  if (!clips.length) {
    return (
      <div className="grid h-[60dvh] place-items-center px-6 text-center">
        <div>
          <h1 className="font-display text-2xl font-medium">{title}</h1>
          <p className="mt-2 text-muted">Nothing to watch yet. New clips arrive every week.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto h-[calc(100dvh-var(--topnav-h,4rem)-var(--bottomnav-h,4.75rem))] w-full max-w-xl px-1 md:h-[calc(100dvh-var(--topnav-h,4rem)-1.5rem)] md:px-0">
      <BrowseStyles />
      <h1 className="sr-only">{title}</h1>
      <div
        ref={scrollerRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={`${title}. Arrow keys move between clips, M toggles sound.`}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain scroll-smooth"
      >
        {clips.map((clip) => (
          <Card
            key={clip.id}
            clip={clip}
            active={activeId === clip.id}
            muted={muted}
            liked={likes.has(clip.id)}
            followed={follows.has(clip.show.slug)}
            onLike={() => setLikes((s) => toggle(s, clip.id))}
            onFollow={() => setFollows((s) => toggle(s, clip.show.slug))}
            onMute={() => setMuted((m) => !m)}
          />
        ))}
      </div>
    </div>
  );
}
