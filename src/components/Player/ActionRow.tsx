"use client";
import { useEffect, useState } from "react";
import { Bookmark, Check, Heart, Share2 } from "lucide-react";
import Lottie from "./SafeLottie";
import { isInLibrary, LIBRARY_EVENT, toggleLibrary, type LibraryKind } from "@/lib/progress";

function useLibrary(kind: LibraryKind, slug: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(isInLibrary(kind, slug));
    sync();
    window.addEventListener(LIBRARY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LIBRARY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [kind, slug]);
  return [on, () => setOn(toggleLibrary(kind, slug))] as const;
}

/** Like / Save / Share. State lives in the progress library (localStorage, mirrored to the server for signed-in viewers). */
export default function ActionRow({
  show,
  episode,
  fill = false,
  className = "",
}: {
  show: { slug: string; title: string };
  episode?: number;
  /** stretch the three buttons to equal widths (phone sheets) */
  fill?: boolean;
  className?: string;
}) {
  const [liked, toggleLike] = useLibrary("liked", show.slug);
  const [saved, toggleSave] = useLibrary("saved", show.slug);
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(0), 1100);
    return () => clearTimeout(t);
  }, [burst]);

  const share = async () => {
    const path = episode ? `/watch/${show.slug}?episode=${episode}` : `/show/${show.slug}`;
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: show.title, text: `Listen to ${show.title} on TaleStream`, url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast("Couldn't copy the link");
    }
  };

  const base = `btn btn-ghost ${fill ? "flex-1 !px-3" : ""}`;

  return (
    <div className={`relative flex items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-pressed={liked}
        onClick={() => {
          if (!liked) setBurst((b) => b + 1);
          toggleLike();
        }}
        className={`${base} relative ${liked ? "!text-accent" : ""}`}
      >
        <Heart size={18} strokeWidth={1.75} fill={liked ? "currentColor" : "none"} />
        {liked ? "Liked" : "Like"}
        {burst > 0 && (
          <span key={burst} className="pointer-events-none absolute left-3 top-1/2 h-14 w-14 -translate-x-[18px] -translate-y-1/2">
            <Lottie name="heart-burst" loop={false} className="block h-full w-full [&>div]:h-full [&>div]:w-full" />
          </span>
        )}
      </button>
      <button type="button" aria-pressed={saved} onClick={() => { toggleSave(); }} className={`${base} ${saved ? "!text-accent" : ""}`}>
        <Bookmark size={18} strokeWidth={1.75} fill={saved ? "currentColor" : "none"} />
        {saved ? "Saved" : "Save"}
      </button>
      <button type="button" onClick={share} className={base}>
        <Share2 size={18} strokeWidth={1.75} /> Share
      </button>
      <span
        role="status"
        className={`glass-pill pointer-events-none !absolute -top-12 left-0 z-30 flex items-center gap-1.5 px-3.5 py-2 text-sm transition-[opacity,transform] duration-200 ${
          toast ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
        }`}
      >
        <Check size={14} className="text-accent" /> {toast}
      </span>
    </div>
  );
}
