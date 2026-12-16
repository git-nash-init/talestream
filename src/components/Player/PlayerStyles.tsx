/** Keyframes used only by the player (kept local so globals.css stays the shared contract). */
const css = `
@keyframes ts-eq { 0%,100% { transform: scaleY(0.25); } 50% { transform: scaleY(1); } }
@keyframes ts-slide-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes ts-sheet-up { from { transform: translateY(100%); } to { transform: none; } }
@keyframes ts-fade { from { opacity: 0; } to { opacity: 1; } }
.ts-eq-bar { transform-origin: bottom; animation: ts-eq 0.9s ease-in-out infinite; }
.ts-paused .ts-eq-bar { animation-play-state: paused; }
.ts-slide-up { animation: ts-slide-up 0.45s var(--ease) both; }
.ts-sheet-up { animation: ts-sheet-up 0.32s cubic-bezier(0.32, 0.72, 0, 1) both; }
.ts-fade { animation: ts-fade 0.25s var(--ease) both; }
@media (min-width: 640px) { .ts-sheet-up { animation: ts-fade 0.2s var(--ease) both; } }
`;

export default function PlayerStyles() {
  return <style href="ts-player-styles" precedence="default">{css}</style>;
}

/** Tiny CSS equalizer for list rows; freezes when `playing` is false. (The big stage indicator is the Lottie `equalizer`.) */
export function EqBars({ playing, className = "", bars = 4 }: { playing: boolean; className?: string; bars?: number }) {
  return (
    <span aria-hidden className={`inline-flex items-end gap-[2px] ${playing ? "" : "ts-paused"} ${className}`}>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className="ts-eq-bar block w-[3px] rounded-full bg-current"
          style={{ height: "100%", animationDelay: `${(i * 0.17) % 0.9}s` }}
        />
      ))}
    </span>
  );
}
