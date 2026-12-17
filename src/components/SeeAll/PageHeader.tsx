import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { PosterArt } from "../Poster";
import BrowseStyles from "./BrowseStyles";
import type { ShowKind } from "@/lib/types";

/**
 * Header for genre / language / collection pages: the name in poster type on the page itself,
 * with the picture beside it running to the edge. `hue` tints the generated art used when there is no picture.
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
    <header className="fade-up">
      <BrowseStyles />
      <div className="relative border-b border-border">
        <div className="relative h-32 overflow-hidden sm:h-44 md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-1/2">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_25%]" />
          ) : (
            <PosterArt hue={hue} kind={kind} seed={hue * 13 + title.length} variant="wide" />
          )}
        </div>
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col justify-end gap-4 py-6 md:min-h-[20rem] md:w-1/2 md:py-10 md:pr-10">
            {backHref && (
              <Link href={backHref} className="-ml-1.5 mb-auto inline-flex min-h-11 w-fit items-center gap-1 text-[15px] font-medium text-muted transition-colors hover:text-fg">
                <ChevronLeft size={18} aria-hidden /> {backLabel}
              </Link>
            )}
            <h1 className="page-title">{title}</h1>
            {(count || description) && (
              <p className="text-muted">
                {description}
                {!!count && description && ". "}
                {!!count && (
                  <span className="tabular-nums">
                    {count} {count === 1 ? "title" : "titles"}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
      {children && <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-10">{children}</div>}
    </header>
  );
}
