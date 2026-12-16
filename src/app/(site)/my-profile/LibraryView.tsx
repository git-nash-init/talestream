"use client";
import { useEffect, useState } from "react";
import { Bookmark, Heart } from "lucide-react";
import ShowCard from "@/components/ShowCard";
import { getLibrary, LIBRARY_EVENT } from "@/lib/progress";
import { readJSON, EmptyState } from "./ui";
import { useResolved } from "./useResolved";

type Sub = "saved" | "liked";

/** Union of the shared library store and the plain "ts:saved" / "ts:liked" string[] keys. */
function slugsFor(kind: Sub): string[] {
  const raw = readJSON<unknown>(`ts:${kind}`, []);
  const extra = Array.isArray(raw) ? raw : [];
  let shared: string[] = [];
  try {
    shared = getLibrary(kind);
  } catch {
    /* ignore */
  }
  return Array.from(new Set([...shared, ...extra])).filter((s): s is string => typeof s === "string");
}

/** Saved + Liked shows. Slugs come from the device (mirrored to the account when signed in). */
export default function LibraryView() {
  const [sub, setSub] = useState<Sub>("saved");
  const [slugs, setSlugs] = useState<{ saved: string[]; liked: string[] } | null>(null);

  useEffect(() => {
    const read = () => setSlugs({ saved: slugsFor("saved"), liked: slugsFor("liked") });
    read();
    window.addEventListener("storage", read);
    window.addEventListener("focus", read);
    window.addEventListener(LIBRARY_EVENT, read);
    return () => {
      window.removeEventListener(LIBRARY_EVENT, read);
      window.removeEventListener("storage", read);
      window.removeEventListener("focus", read);
    };
  }, []);

  const saved = useResolved(slugs ? slugs.saved.map((slug) => ({ slug })) : null);
  const liked = useResolved(slugs ? slugs.liked.map((slug) => ({ slug })) : null);
  const rows = sub === "saved" ? saved : liked;

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {(
          [
            ["saved", "Saved", Bookmark, saved],
            ["liked", "Liked", Heart, liked],
          ] as const
        ).map(([id, label, Icon, list]) => (
          <button key={id} type="button" data-active={sub === id} onClick={() => setSub(id)} className="chip !min-h-11 gap-2 !px-4">
            <Icon size={16} strokeWidth={1.75} />
            {label}
            {list && <span className="text-[13px] tabular-nums opacity-75">{list.length}</span>}
          </button>
        ))}
      </div>

      {!rows ? (
        <div className="grid grid-cols-2 gap-4 min-[480px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton aspect-[2/3] !rounded-[var(--r-md)]" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={sub === "saved" ? "Nothing saved yet" : "No liked shows yet"}
          sub={sub === "saved" ? "Tap Save on a show and it waits for you here." : "Tap Like on a show you enjoyed and it lands here."}
          cta={{ href: "/popular", label: "Find something to play" }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 min-[480px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {rows.map(({ show }, i) => (
            <div key={show.slug} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <ShowCard show={show} className="w-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
