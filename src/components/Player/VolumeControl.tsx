"use client";
import { Volume1, Volume2, VolumeX } from "lucide-react";

/** Mute button with an always-visible volume slider beside it (phones included). */
export default function VolumeControl({
  volume,
  muted,
  onVolume,
  onToggleMute,
  className = "",
}: {
  volume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onToggleMute: () => void;
  className?: string;
}) {
  const level = muted ? 0 : volume;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return (
    <div className={`flex shrink-0 items-center ${className}`}>
      <button type="button" aria-label={muted ? "Unmute (m)" : "Mute (m)"} onClick={onToggleMute} className="icon-btn shrink-0">
        <Icon size={20} strokeWidth={1.75} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={level}
        aria-label="Volume"
        onChange={(e) => onVolume(Number(e.target.value))}
        style={{ backgroundImage: `linear-gradient(to right, var(--accent) ${level * 100}%, color-mix(in srgb, var(--fg) 18%, transparent) ${level * 100}%)` }}
        className="h-11 w-20 bg-transparent bg-clip-content bg-origin-content py-[19px] shrink-0 cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/70 sm:w-28 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[var(--fg)] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--fg)]"
      />
    </div>
  );
}
