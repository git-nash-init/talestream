"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pause, Play, SkipForward, X } from "lucide-react";
import Cover from "./Player/Cover";
import PlayerStyles from "./Player/PlayerStyles";
import Lottie from "./Player/SafeLottie";
import { player, usePlayer } from "./Player/store";
import { isLocked } from "./Player/types";
import { pullLibrary, setServerSync } from "@/lib/progress";
import { useViewer } from "@/lib/useViewer";

/**
 * Docked bar with the current session (a floating card on wide screens). Mounted once in the root layout.
 * Phones: a pill above the bottom tab bar. Desktop: bottom-right card.
 * Hidden on /watch (the full player is there), /login and /admin.
 * This is also where the signed-in viewer is handed to the player store and progress sync.
 */
export default function MiniPlayer() {
  const path = usePathname();
  const s = usePlayer();
  const { viewer, loading } = useViewer();

  // who is listening: unlocks paid episodes for subscribers, turns on server progress + library sync
  useEffect(() => {
    if (loading) return;
    setServerSync(!!viewer);
    player.setViewer(!!viewer?.isSubscriber, true);
    if (viewer) void pullLibrary();
  }, [viewer, loading]);

  // After a full reload, bring back the last session (paused).
  useEffect(() => player.restoreLast(), []);

  if (!s.show || !s.episode || path.startsWith("/watch") || path.startsWith("/login") || path.startsWith("/admin")) return null;
  const { show, episode } = s;
  const locked = isLocked(episode, s.subscriber);
  const pct = s.duration ? Math.min(100, (s.position / s.duration) * 100) : 0;
  const idx = s.episodes.findIndex((e) => e.number === episode.number);
  const hasNext = idx >= 0 && idx < s.episodes.length - 1;
  const href = `/watch/${show.slug}?episode=${episode.number}`;

  return (
    <div className="ts-slide-up pointer-events-none fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-50 md:inset-x-auto md:bottom-5 md:right-5 md:w-[400px]">
      <PlayerStyles />
      <div className="panel-strong pointer-events-auto relative overflow-hidden max-md:!rounded-none max-md:border-x-0">
        <div className="flex items-center gap-2 py-1.5 pl-1.5 pr-1.5">
          <Link
            href={href}
            aria-label={`Open player: ${show.title}, ${episode.title}`}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-[var(--r-sm)]"
          >
            <Cover show={show} ratio="1 / 1" rounded="rounded-[var(--r-sm)]" className="w-11 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-tight">{show.title}</span>
              <span className="flex items-center gap-1.5 text-[13px] leading-tight text-muted">
                {s.playing && <Lottie name="equalizer" className="block h-[18px] w-[18px] shrink-0 [&>div]:h-full [&>div]:w-full" />}
                <span className="truncate">{episode.title}</span>
              </span>
            </span>
          </Link>
          <button
            type="button"
            aria-label={s.playing ? "Pause" : "Play"}
            onClick={player.toggle}
            disabled={locked}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--r-sm)] bg-accent text-[var(--accent-ink)] transition-[transform,background-color] duration-200 active:scale-90 disabled:opacity-40 [@media(hover:hover)]:hover:bg-[var(--accent-hover)]"
          >
            {s.playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="translate-x-px" />}
          </button>
          <button type="button" aria-label="Next episode" onClick={player.next} disabled={!hasNext} className="icon-btn disabled:opacity-35">
            <SkipForward size={19} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Close player" onClick={player.close} className="icon-btn !min-w-10 text-muted hover:text-fg">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-fg/15">
          <div className="h-full w-full origin-left bg-accent" style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </div>
    </div>
  );
}
