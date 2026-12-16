"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Play, RotateCcw } from "lucide-react";
import { formatTime } from "@/lib/data";
import { getProgress, PROGRESS_EVENT } from "@/lib/progress";
import type { ProgressEntry } from "@/lib/types";
import type { PlayEpisode } from "./types";

/** Primary action on the show page: "Play episode 1" or "Resume episode N" (read after mount to avoid a hydration mismatch). */
export default function PlayButton({ slug, episodes, className = "" }: { slug: string; episodes: PlayEpisode[]; className?: string }) {
  const [progress, setP] = useState<ProgressEntry | null | undefined>(undefined);
  useEffect(() => {
    const sync = () => setP(getProgress(slug));
    sync();
    window.addEventListener(PROGRESS_EVENT, sync);
    return () => window.removeEventListener(PROGRESS_EVENT, sync);
  }, [slug]);

  const first = episodes[0]?.number ?? 1;
  if (!episodes.length) {
    return <span className="btn btn-ghost cursor-not-allowed opacity-60">Episodes coming soon</span>;
  }

  const ep = progress ? episodes.find((e) => e.number === progress.episode) : undefined;
  const resumable = !!(progress && ep && progress.positionSec > 3 && progress.positionSec < ep.durationSec - 5);
  const target = resumable ? progress!.episode : first;
  const left = resumable && ep ? Math.max(0, ep.durationSec - progress!.positionSec) : 0;
  const pct = resumable && ep ? Math.min(100, (progress!.positionSec / ep.durationSec) * 100) : 0;

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <Link
        href={`/watch/${slug}?episode=${target}`}
        className={`btn btn-primary !min-h-[52px] !px-7 text-base ${progress === undefined ? "opacity-0" : "fade-up"}`}
      >
        {resumable ? <RotateCcw size={19} strokeWidth={1.75} /> : <Play size={19} fill="currentColor" strokeWidth={1.75} />}
        {resumable ? `Resume episode ${target}` : `Play episode ${target}`}
      </Link>
      {resumable && (
        <div className="fade-up flex items-center gap-2.5 text-[13px] tabular-nums text-muted">
          <span className="h-1 w-28 overflow-hidden rounded-full bg-fg/15">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </span>
          {formatTime(left)} left
        </div>
      )}
    </div>
  );
}
