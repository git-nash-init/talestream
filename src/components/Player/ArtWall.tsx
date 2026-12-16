import { coverBackground } from "./Cover";

/**
 * Decorative wall of generated covers: gives glass panels real colour to sit on (login, subscribe).
 * Purely visual: aria-hidden, no data. Words are plain Hindi / English story words.
 */
const TILES: { word: string; hue: number }[] = [
  { word: "Kahani", hue: 8 },
  { word: "रात", hue: 32 },
  { word: "Safar", hue: 188 },
  { word: "मौसम", hue: 342 },
  { word: "Dastaan", hue: 22 },
  { word: "याद", hue: 160 },
  { word: "Chai", hue: 40 },
  { word: "कहानी", hue: 352 },
  { word: "Raaste", hue: 205 },
  { word: "दास्तान", hue: 14 },
  { word: "Monsoon", hue: 172 },
  { word: "सफ़र", hue: 48 },
];

export default function ArtWall({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute -inset-x-[8%] -top-[6%] grid -rotate-[5deg] grid-cols-4 gap-3 sm:grid-cols-6 sm:gap-4 lg:grid-cols-6">
        {[...TILES, ...TILES].slice(0, 18).map((t, i) => (
          <div
            key={i}
            className="relative aspect-[2/3] overflow-hidden rounded-[var(--r-md)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]"
            style={{ background: coverBackground(t.hue + (i > 11 ? 18 : 0)), marginTop: i % 2 ? "2.25rem" : 0 }}
          >
            <span className="font-display absolute bottom-2.5 left-3 text-lg font-semibold leading-none text-white/80">{t.word}</span>
          </div>
        ))}
      </div>
      {/* melt into the page colour so the wall reads as backdrop, not content */}
      <div className="absolute inset-0 bg-gradient-to-b from-bg/55 via-bg/35 to-bg" />
    </div>
  );
}
