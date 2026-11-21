import type { Show } from "@/lib/types";

/** Generated gradient poster (original artwork, no third-party images). */
export default function Poster({
  show,
  className = "",
  ratio = "2/3",
}: {
  show: Pick<Show, "title" | "hue">;
  className?: string;
  ratio?: "2/3" | "16/9" | "9/16" | "1/1";
}) {
  const h = show.hue;
  return (
    <div
      className={`relative overflow-hidden rounded-lg ${className}`}
      style={{ aspectRatio: ratio.replace("/", " / ") }}
    >
      <div
        className="poster-img absolute inset-0"
        style={{
          background: `radial-gradient(120% 80% at 20% 10%, hsl(${h} 80% 55%) 0%, transparent 60%), linear-gradient(160deg, hsl(${(h + 40) % 360} 70% 35%), hsl(${(h + 200) % 360} 60% 12%))`,
        }}
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 pt-8">
        <p className="line-clamp-2 text-sm font-bold leading-tight">{show.title}</p>
      </div>
    </div>
  );
}
