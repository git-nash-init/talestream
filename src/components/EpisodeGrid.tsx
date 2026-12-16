"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { formatTime } from "@/lib/data";
import { getProgress, PROGRESS_EVENT } from "@/lib/progress";
import { EqBars } from "./Player/PlayerStyles";
import { usePlayer } from "./Player/store";
import { isLocked, type PlayEpisode } from "./Player/types";
import Paywall from "./Paywall";

const PAGE = 20;

/**
 * Episode list with "1 - 20", "21 - 40" range tabs and paywall locks. Tappable rows are at least 64px tall.
 * Link mode (default) navigates to /watch; pass `onSelect` to handle taps in place.
 * Locked rows open the Paywall sheet instead of navigating.
 */
export default function EpisodeGrid({
  show,
  episodes,
  current,
  playing = false,
  onSelect,
  layout = "list",
}: {
  show: { slug: string; title: string };
  episodes: PlayEpisode[];
  current?: number;
  playing?: boolean;
  onSelect?: (episode: PlayEpisode) => void;
  layout?: "list" | "grid";
}) {
  const { subscriber } = usePlayer();
  const ranges = useMemo(
    () => Array.from({ length: Math.ceil(episodes.length / PAGE) }, (_, i) => [i * PAGE, Math.min((i + 1) * PAGE, episodes.length)] as const),
    [episodes.length],
  );
  const indexOf = (n?: number) => (n ? Math.max(0, episodes.findIndex((e) => e.number === n)) : 0);
  const rangeOf = (n?: number) => Math.floor(indexOf(n) / PAGE);
  const [tab, setTab] = useState(rangeOf(current));
  // follow the playing episode (e.g. auto-advance into the next range)
  const [prevCurrent, setPrevCurrent] = useState(current);
  if (prevCurrent !== current) {
    setPrevCurrent(current);
    setTab(rangeOf(current));
  }

  // where the listener left off (read after mount: localStorage)
  const [resume, setResume] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setResume(getProgress(show.slug)?.episode ?? null);
    sync();
    window.addEventListener(PROGRESS_EVENT, sync);
    return () => window.removeEventListener(PROGRESS_EVENT, sync);
  }, [show.slug]);

  const [paywall, setPaywall] = useState(false);
  const hasPaid = episodes.some((e) => !e.isFree);

  if (!episodes.length) return null;
  const [from, to] = ranges[tab] ?? ranges[0];
  const visible = episodes.slice(from, to);
  const label = (a: number, b: number) => `${episodes[a].number} - ${episodes[b - 1].number}`;

  return (
    <section aria-label="Episodes">
      {ranges.length > 1 && (
        <div role="tablist" aria-label="Episode ranges" className="no-scrollbar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {ranges.map(([a, b], i) => (
            <button
              key={a}
              role="tab"
              type="button"
              aria-selected={i === tab}
              data-active={i === tab}
              onClick={() => setTab(i)}
              className="chip shrink-0 whitespace-nowrap !min-h-10 tabular-nums"
            >
              {label(a, b)}
            </button>
          ))}
        </div>
      )}

      <ul key={tab} className={`fade-up ${layout === "grid" ? "grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10" : "flex flex-col"}`}>
        {visible.map((ep) => {
          const active = ep.number === current;
          const locked = isLocked(ep, subscriber);
          const ariaLabel = `Episode ${ep.number}, ${ep.title}${locked ? ", Premium" : ""}`;

          const inner =
            layout === "grid" ? (
              <>
                <span className="tabular-nums">{ep.number}</span>
                {locked && <Lock size={10} className="absolute right-1.5 top-1.5 text-muted" />}
              </>
            ) : (
              <>
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-[var(--r-sm)] text-sm font-semibold tabular-nums transition-colors duration-200 ${
                    active ? "bg-accent text-[var(--accent-ink)]" : "bg-[var(--surface-2)] text-muted"
                  }`}
                >
                  {active ? <EqBars playing={playing} className="h-4" bars={3} /> : ep.number}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[15px] font-medium ${active ? "text-accent" : ""}`}>{ep.title}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-[13px] tabular-nums text-muted">
                    {formatTime(ep.durationSec)}
                    {!active && resume === ep.number && <span className="font-medium text-fg">Resume</span>}
                  </span>
                </span>
                {locked ? (
                  <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-muted">
                    <Lock size={15} strokeWidth={1.75} /> Premium
                  </span>
                ) : hasPaid && ep.isFree ? (
                  <span className="shrink-0 text-[13px] text-muted">Free</span>
                ) : (
                  <Play size={16} strokeWidth={1.75} className="shrink-0 text-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-60" />
                )}
              </>
            );

          const cls =
            layout === "grid"
              ? `relative grid aspect-square min-h-11 w-full place-items-center rounded-[var(--r-sm)] text-sm font-semibold transition-[background-color,transform] duration-200 active:scale-95 ${
                  active ? "bg-accent text-[var(--accent-ink)]" : locked ? "bg-[var(--surface)] text-muted" : "bg-[var(--surface-2)]"
                }`
              : `group flex min-h-16 w-full items-center gap-3.5 rounded-[var(--r-md)] px-2.5 py-2 text-left transition-[background-color,transform] duration-200 active:scale-[0.99] [@media(hover:hover)]:hover:bg-[var(--glass-hover)] ${
                  active ? "bg-[var(--glass-hover)]" : ""
                }`;

          const row = locked ? (
            <button type="button" aria-label={ariaLabel} onClick={() => setPaywall(true)} className={cls}>
              {inner}
            </button>
          ) : onSelect ? (
            <button type="button" aria-label={ariaLabel} aria-current={active || undefined} onClick={() => onSelect(ep)} className={cls}>
              {inner}
            </button>
          ) : (
            <Link href={`/watch/${show.slug}?episode=${ep.number}`} aria-label={ariaLabel} aria-current={active || undefined} className={cls}>
              {inner}
            </Link>
          );

          return (
            <li key={ep.number} className={layout === "list" ? "border-b border-[var(--border)] last:border-b-0" : undefined}>
              {row}
            </li>
          );
        })}
      </ul>

      <Paywall open={paywall} onClose={() => setPaywall(false)} showTitle={show.title} />
    </section>
  );
}
