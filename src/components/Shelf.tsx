"use client";
import { useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ShowCard from "./ShowCard";
import type { Show } from "@/lib/types";

export default function Shelf({
  title,
  shows,
  ranked = false,
  seeAllHref,
}: {
  title: string;
  shows: Show[];
  ranked?: boolean;
  seeAllHref?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 480, behavior: "smooth" });
  if (!shows.length) return null;
  return (
    <section className="group/shelf fade-up px-4 py-4 md:px-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold md:text-xl">{title}</h2>
        {seeAllHref && (
          <Link href={seeAllHref} className="hover-underline text-sm text-muted hover:text-fg">
            See all
          </Link>
        )}
      </div>
      <div className="relative">
        <button
          aria-label="Scroll left"
          onClick={() => scroll(-1)}
          className="icon-btn absolute -left-3 top-1/3 z-10 hidden bg-black/70 opacity-0 transition-opacity group-hover/shelf:opacity-100 md:inline-flex"
        >
          <ChevronLeft />
        </button>
        <div ref={ref} className="no-scrollbar flex gap-4 overflow-x-auto scroll-smooth py-2">
          {shows.map((s, i) => (
            <ShowCard key={s.slug} show={s} rank={ranked ? i + 1 : undefined} />
          ))}
        </div>
        <button
          aria-label="Scroll right"
          onClick={() => scroll(1)}
          className="icon-btn absolute -right-3 top-1/3 z-10 hidden bg-black/70 opacity-0 transition-opacity group-hover/shelf:opacity-100 md:inline-flex"
        >
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
