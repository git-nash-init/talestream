import Link from "next/link";
import { Play, Headphones } from "lucide-react";
import Poster from "./Poster";
import { formatCount } from "@/lib/data";
import type { Show } from "@/lib/types";

export default function ShowCard({ show, rank, className = "w-36 sm:w-40" }: { show: Show; rank?: number; className?: string }) {
  return (
    <Link href={`/show/${show.slug}`} className={`group block shrink-0 ${className}`}>
      <div className="hover-card relative rounded-lg">
        {rank !== undefined && (
          <span className="absolute -left-2 -top-2 z-10 rounded-full bg-accent px-2 py-0.5 text-xs font-extrabold">#{rank}</span>
        )}
        <Poster show={show} />
        <span className="play-fab absolute bottom-10 right-2 grid h-9 w-9 place-items-center rounded-full bg-accent shadow-lg">
          <Play size={16} fill="currentColor" />
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-muted transition-colors group-hover:text-fg">
        <Headphones size={12} /> {formatCount(show.plays)}
        {show.isNew && <span className="ml-auto rounded bg-accent/90 px-1.5 text-[10px] font-bold text-white">NEW</span>}
      </div>
    </Link>
  );
}
