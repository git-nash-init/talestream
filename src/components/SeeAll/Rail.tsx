"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import BrowseStyles from "./BrowseStyles";

/**
 * Horizontal scroll rail: scroll-snap, edge fade that shows when more is off-screen,
 * and glass arrow buttons for mouse users (touch users just swipe).
 * The scroller bleeds to the viewport edges inside a padded page gutter.
 */
export default function Rail({
  children,
  label,
  gap = "gap-3 sm:gap-4",
  className = "",
}: {
  children: ReactNode;
  label: string;
  gap?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);

  const scrollBy = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  const mask = edges.left && edges.right ? "ts-fade-lr" : edges.right ? "ts-fade-r" : edges.left ? "ts-fade-l" : "";

  return (
    <div className="group/rail relative">
      <BrowseStyles />
      <div
        ref={ref}
        onScroll={measure}
        role="group"
        aria-label={label}
        className={`no-scrollbar -mx-4 flex snap-x snap-proximity overflow-x-auto scroll-px-4 px-4 py-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10 ${gap} ${mask} ${className}`}
      >
        {children}
      </div>
      <button
        type="button"
        aria-label={`Scroll ${label} left`}
        onClick={() => scrollBy(-1)}
        tabIndex={edges.left ? 0 : -1}
        className={`glass-pill !absolute left-1 top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center transition-opacity duration-200 [@media(hover:hover)]:grid ${
          edges.left ? "opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        aria-label={`Scroll ${label} right`}
        onClick={() => scrollBy(1)}
        tabIndex={edges.right ? 0 : -1}
        className={`glass-pill !absolute right-1 top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center transition-opacity duration-200 [@media(hover:hover)]:grid ${
          edges.right ? "opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
