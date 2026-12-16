import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { PosterArt } from "../Poster";
import BrowseStyles from "./BrowseStyles";
import type { ShowKind } from "@/lib/types";

/**
 * Header for genre / language / collection pages: a generated-art banner with a glass title plate,
 * so the glass has something to sit on. `hue` tints the art.
 */
export default function BrowseHeader({
  title,
  count,
  hue = 20,
  kind = "original",
  backHref = "/explore",
  backLabel = "Explore",
  description,
  imageUrl,
  children,
}: {
  title: string;
  count?: number;
  hue?: number;
  kind?: ShowKind;
  /** pass null on top-level tabs (no back link) */
  backHref?: string | null;
  backLabel?: string;
  description?: string;
  /** uploaded cover image; replaces the generated art when set */
  imageUrl?: string | null;
  children?: ReactNode;
}) {
  return (
    <header className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 sm:pt-5 lg:px-10">
      <BrowseStyles />
      <div className="fade-up relative isolate overflow-hidden rounded-[var(--r-lg)] border border-border">
        <div className="absolute inset-0 -z-10">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <PosterArt hue={hue} kind={kind} seed={hue * 13 + title.length} variant="wide" />
          )}
        </div>
        <div className="flex min-h-[10.5rem] flex-col justify-between gap-6 p-3 sm:min-h-[13rem] sm:p-5">
          {backHref && (
            <Link href={backHref} className="glass-pill inline-flex h-11 w-fit items-center gap-1 pl-2.5 pr-4 text-sm font-medium transition-colors hover:bg-[var(--glass-hover)]">
              <ChevronLeft size={17} aria-hidden /> {backLabel}
            </Link>
          )}
          <div className="glass-strong mt-auto w-fit max-w-full px-5 py-4 sm:px-6">
            <h1 className="font-display text-[clamp(1.75rem,5vw,3.25rem)] font-medium leading-[1.05] tracking-[-0.03em]">{title}</h1>
            {(count !== undefined || description) && (
              <p className="mt-1 text-sm tabular-nums text-muted">
                {count !== undefined && `${count} ${count === 1 ? "title" : "titles"}`}
                {count !== undefined && description && " / "}
                {description}
              </p>
            )}
          </div>
        </div>
      </div>
      {children}
    </header>
  );
}
