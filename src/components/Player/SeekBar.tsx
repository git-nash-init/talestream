"use client";
import { useRef, useState } from "react";
import { formatTime } from "@/lib/data";

/**
 * Seek bar built for thumbs: a 44px-tall hit area with a 6px track, a big handle that is always
 * visible on touch screens, a live time bubble while scrubbing, and full keyboard support.
 */
export default function SeekBar({
  position,
  duration,
  onSeek,
  disabled = false,
  buffered = 0,
  compact = false,
}: {
  position: number;
  duration: number;
  onSeek: (sec: number) => void;
  disabled?: boolean;
  /** end (seconds) of the downloaded range around the playhead; drawn as a faint fill behind the progress */
  buffered?: number;
  /** floating-on-video look: light text, times beside the bar instead of under it */
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const secAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !duration) return 0;
    return Math.min(Math.max(0, (clientX - r.left) / r.width), 1) * duration;
  };

  const shown = drag ?? position;
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0;
  const bufPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const bubble = drag ?? hover;
  const bubblePct = bubble !== null && duration ? (bubble / duration) * 100 : 0;
  const dragging = drag !== null;

  return (
    <div className={`w-full ${compact ? "flex items-center gap-3 text-white" : ""} ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {compact && <span className="w-12 shrink-0 text-right text-xs tabular-nums text-white/85 [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">{formatTime(shown)}</span>}
      <div
        ref={ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${formatTime(shown)} of ${formatTime(duration)}`}
        data-dragging={dragging}
        className={`group relative flex h-11 ${compact ? "min-w-0 flex-1" : ""} cursor-pointer touch-none select-none items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/70`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(secAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse") setHover(secAt(e.clientX));
          if (drag !== null) setDrag(secAt(e.clientX));
        }}
        onPointerUp={(e) => {
          if (drag !== null) onSeek(secAt(e.clientX));
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 30 : 5;
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") onSeek(position - step);
          else if (e.key === "ArrowRight" || e.key === "ArrowUp") onSeek(position + step);
          else if (e.key === "Home") onSeek(0);
          else if (e.key === "End") onSeek(duration);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {/* track */}
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-fg/15 transition-[height] duration-200 group-data-[dragging=true]:h-2 [@media(hover:hover)]:group-hover:h-2">
          <div aria-hidden className="absolute inset-y-0 left-0 rounded-full bg-fg/20" style={{ width: `${bufPct}%` }} />
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
        {/* handle */}
        <div
          className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-bg shadow-[0_2px_8px_rgb(0_0_0/0.35)] transition-transform duration-200 [@media(hover:hover)]:scale-0 [@media(hover:hover)]:group-hover:scale-100 [@media(hover:hover)]:group-focus-visible:scale-100 group-data-[dragging=true]:!scale-125"
          style={{ left: `${pct}%` }}
        />
        {/* time bubble */}
        {bubble !== null && (
          <div
            className="glass-pill pointer-events-none !absolute -top-8 -translate-x-1/2 px-2.5 py-1 text-xs font-semibold tabular-nums"
            style={{ left: `clamp(24px, ${bubblePct}%, calc(100% - 24px))` }}
          >
            {formatTime(bubble)}
          </div>
        )}
      </div>
      {compact ? (
        <span className="w-12 shrink-0 text-xs tabular-nums text-white/85 [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">-{formatTime(Math.max(0, duration - shown))}</span>
      ) : (
        <div className="-mt-1 flex justify-between px-0.5 text-[13px] tabular-nums text-muted">
          <span>{formatTime(shown)}</span>
          <span>-{formatTime(Math.max(0, duration - shown))}</span>
        </div>
      )}
    </div>
  );
}
