import type { ReactNode } from "react";
import type { Show, ShowKind } from "@/lib/types";

/**
 * Generated poster art (original, no third-party images). Each show gets a small illustrated scene
 * (horizon, ridges, rings, beams or bars depending on its kind), tinted by its hue.
 * When a show has a real cover (`coverUrl`) that is used instead.
 */
export type PosterShow = Pick<Show, "title" | "hue"> & { kind?: ShowKind; coverUrl?: string | null };
type Variant = "portrait" | "wide" | "tall" | "square";

const DIMS: Record<Variant, [number, number]> = {
  portrait: [200, 300],
  wide: [320, 180],
  tall: [180, 320],
  square: [200, 200],
};

function rng(seed: number) {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function ridge(w: number, h: number, base: number, amp: number, phase: number, freq: number) {
  const steps = 28;
  let d = `M0 ${h}`;
  for (let i = 0; i <= steps; i++) {
    const x = (w * i) / steps;
    const y = base + amp * Math.sin(i * freq + phase) + amp * 0.45 * Math.sin(i * freq * 2.3 + phase * 1.7);
    d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${d} L${w} ${h} Z`;
}

export function PosterArt({
  hue,
  kind = "original",
  seed,
  variant = "portrait",
}: {
  hue: number;
  kind?: ShowKind;
  seed?: number;
  variant?: Variant;
}) {
  const [w, h] = DIMS[variant];
  const r = rng((seed ?? hue * 31) + 17);
  const u = Math.min(w, h) / 200;
  const horizon = h * (0.6 + r() * 0.1);
  const cx = w * (0.28 + r() * 0.44);
  const cy = horizon - h * (0.1 + r() * 0.14);
  const cr = Math.min(w, h) * (0.15 + r() * 0.07);
  const sun = `hsl(${(hue + 38) % 360} 58% 80%)`;
  const line = `hsl(${(hue + 38) % 360} 50% 86%)`;
  const l1 = `hsl(${hue} 36% 26%)`;
  const l2 = `hsl(${hue} 40% 16%)`;
  const l3 = `hsl(${hue} 44% 8%)`;

  let shapes: ReactNode;
  if (kind === "audiobook") {
    shapes = (
      <>
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={cx} cy={cy} r={cr * (1 + i * 0.62)} fill="none" stroke={line} strokeOpacity={0.5 - i * 0.085} strokeWidth={1.4 * u} />
        ))}
        <circle cx={cx} cy={cy} r={cr * 0.8} fill={sun} fillOpacity={0.92} />
        <path d={ridge(w, h, horizon + h * 0.06, h * 0.025, r() * 6, 0.5)} fill={l2} />
        <path d={ridge(w, h, horizon + h * 0.17, h * 0.03, r() * 6, 0.4)} fill={l3} />
      </>
    );
  } else if (kind === "tv") {
    const beams = [0, 1, 2].map((i) => {
      const a = w * (0.1 + i * 0.32 + r() * 0.1);
      return `${cx},${cy} ${a},${h} ${a + w * (0.16 + r() * 0.12)},${h}`;
    });
    const blocks: ReactNode[] = [];
    let x = -4;
    while (x < w) {
      const bw = (10 + r() * 22) * u;
      const bh = h * (0.1 + r() * 0.2);
      blocks.push(<rect key={x} x={x} y={h - bh - h * 0.03} width={bw} height={bh + h * 0.04} fill={r() > 0.5 ? l2 : l3} />);
      x += bw + 1.5 * u;
    }
    shapes = (
      <>
        <circle cx={cx} cy={cy} r={cr * 0.7} fill={sun} fillOpacity={0.9} />
        {beams.map((p, i) => (
          <polygon key={i} points={p} fill={line} fillOpacity={0.1} />
        ))}
        <rect x={0} y={h * 0.84} width={w} height={h * 0.2} fill={l3} />
        {blocks}
      </>
    );
  } else if (kind === "byte") {
    const bars: ReactNode[] = [];
    const n = variant === "wide" ? 26 : 14;
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const bh = h * (0.14 + r() * 0.34);
      bars.push(<rect key={i} x={i * bw + bw * 0.18} y={h - bh} width={bw * 0.64} height={bh} rx={bw * 0.32} fill={i % 3 === 0 ? l1 : l2} />);
    }
    shapes = (
      <>
        <circle cx={cx} cy={cy} r={cr * 1.25} fill={sun} fillOpacity={0.9} />
        <circle cx={cx} cy={cy} r={cr * 1.75} fill="none" stroke={line} strokeOpacity={0.3} strokeWidth={1.2 * u} />
        {bars}
      </>
    );
  } else {
    shapes = (
      <>
        <circle cx={cx} cy={cy} r={cr} fill={sun} fillOpacity={0.94} />
        <path d={ridge(w, h, horizon, h * 0.045, r() * 6, 0.42)} fill={l1} />
        <path d={ridge(w, h, horizon + h * 0.11, h * 0.05, r() * 6, 0.33)} fill={l2} />
        <path d={ridge(w, h, horizon + h * 0.22, h * 0.04, r() * 6, 0.55)} fill={l3} />
      </>
    );
  }

  return (
    <div
      aria-hidden
      className="poster-img absolute inset-0"
      style={{ background: `linear-gradient(176deg, hsl(${hue} 38% 15%) 0%, hsl(${(hue + 14) % 360} 42% 29%) 46%, hsl(${(hue + 30) % 360} 52% 47%) ${Math.round((horizon / h) * 100)}%, hsl(${hue} 36% 12%) 100%)` }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        {shapes}
      </svg>
    </div>
  );
}

export default function Poster({
  show,
  className = "",
  ratio = "2/3",
  caption = true,
  focus,
}: {
  show: PosterShow;
  /** anchor of the cover when it is cropped, in percent (default: centre) */
  focus?: { x: number; y: number };
  className?: string;
  /** "fill" stretches to the parent (use inside an absolutely positioned box) and swaps portrait/wide art by width */
  ratio?: "2/3" | "16/9" | "9/16" | "1/1" | "fill";
  /** title printed on the art; turn off when the parent draws its own caption */
  caption?: boolean;
}) {
  const seed = show.hue * 31 + show.title.length * 7;
  const kind = show.kind ?? "original";
  const variant: Variant = ratio === "16/9" ? "wide" : ratio === "9/16" ? "tall" : ratio === "1/1" ? "square" : "portrait";
  const fill = ratio === "fill";

  return (
    <div
      className={`overflow-hidden rounded-[var(--r-md)] ${fill ? "absolute inset-0" : "relative"} ${className}`}
      style={fill ? undefined : { aspectRatio: ratio.replace("/", " / ") }}
    >
      {show.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={show.coverUrl} alt="" loading="lazy" decoding="async" className="poster-img absolute inset-0 h-full w-full object-cover" style={focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined} />
      ) : fill ? (
        <>
          <div className="absolute inset-0 md:hidden">
            <PosterArt hue={show.hue} kind={kind} seed={seed} variant="tall" />
          </div>
          <div className="absolute inset-0 hidden md:block">
            <PosterArt hue={show.hue} kind={kind} seed={seed} variant="wide" />
          </div>
        </>
      ) : (
        <PosterArt hue={show.hue} kind={kind} seed={seed} variant={variant} />
      )}
      {caption && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3 pt-10">
          <p className="font-display line-clamp-3 text-[0.95rem] font-semibold leading-[1.1] text-white">{show.title}</p>
        </div>
      )}
    </div>
  );
}
