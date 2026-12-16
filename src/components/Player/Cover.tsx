import type { CSSProperties } from "react";

type CoverShow = { title: string; hue: number; coverUrl?: string | null };

/** First visible character of a title (works for Devanagari too). */
const initial = (t: string) => Array.from(t.trim())[0]?.toLocaleUpperCase() ?? "T";

/** Generated cover art for a hue: layered tones plus one oversized letter. Original artwork, nothing third-party. */
export function coverBackground(hue: number): CSSProperties["background"] {
  const h = ((hue % 360) + 360) % 360;
  return [
    `radial-gradient(90% 70% at 18% 8%, hsl(${h} 70% 58% / 0.9), transparent 62%)`,
    `linear-gradient(160deg, hsl(${(h + 26) % 360} 58% 36%), hsl(${(h + 200) % 360} 48% 13%))`,
  ].join(",");
}

/**
 * Cover / poster. Uses the uploaded cover image when there is one, otherwise the generated art.
 * Server-component safe (no hooks). Sizes itself with `aspect-ratio`, never a fixed height.
 */
export default function Cover({
  show,
  ratio = "2 / 3",
  className = "",
  rounded = "rounded-[var(--r-md)]",
  eager = false,
}: {
  show: CoverShow;
  ratio?: string;
  className?: string;
  rounded?: string;
  eager?: boolean;
}) {
  return (
    <div
      className={`relative isolate overflow-hidden [container-type:inline-size] ${rounded} ${className}`}
      style={{ aspectRatio: ratio }}
    >
      {show.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={show.coverUrl}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <>
          <div aria-hidden className="absolute inset-0" style={{ background: coverBackground(show.hue) }} />
          <span
            aria-hidden
            className="font-display absolute -bottom-[0.14em] -left-[0.04em] select-none leading-none text-white/[0.14]"
            style={{ fontSize: "78cqw", fontWeight: 600, letterSpacing: "-0.04em" }}
          >
            {initial(show.title)}
          </span>
        </>
      )}
      {/* hairline edge so covers hold their shape on both themes */}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]" />
    </div>
  );
}
