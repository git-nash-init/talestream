"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Search, User } from "lucide-react";
import LanguageMenu from "./LanguageMenu";
import ThemeToggle from "./ThemeToggle";
import BrowseStyles from "./SeeAll/BrowseStyles";

const TABS = [
  { href: "/popular", label: "Popular" },
  { href: "/audio-books", label: "Audiobooks" },
  { href: "/originals", label: "Originals" },
  { href: "/new-hot", label: "New & Hot" },
  { href: "/pricing", label: "Pricing" },
];

function activeTab(path: string): string | null {
  if (path === "/" || path.startsWith("/popular")) return "/popular";
  return TABS.find((t) => path.startsWith(t.href))?.href ?? null;
}

/** Tabs with a glass indicator that slides to the active item. */
function Tabs({ active, variant }: { active: string | null; variant: "pill" | "row" }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const [armed, setArmed] = useState(false); // no slide on the very first placement

  const measure = useCallback(() => {
    const el = wrap.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setBox(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [active, measure]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    const t = window.setTimeout(() => setArmed(true), 60);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  }, [measure]);

  // keep the active tab in view in the scrolling phone row
  useEffect(() => {
    if (variant !== "row") return;
    wrap.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active, variant]);

  return (
    <div
      ref={wrap}
      className={
        variant === "pill"
          ? "relative flex items-center rounded-full border border-border bg-surface p-1"
          : "no-scrollbar relative flex items-center gap-0.5 overflow-x-auto px-2"
      }
    >
      <span
        aria-hidden
        className={`pointer-events-none absolute left-0 rounded-full border border-border ${
          variant === "pill" ? "inset-y-1" : "inset-y-0.5"
        } ${armed ? "transition-[transform,width,opacity] duration-[350ms] ease-[var(--ease)]" : ""}`}
        style={{
          width: box?.w ?? 0,
          transform: `translateX(${box?.x ?? 0}px)`,
          opacity: box ? 1 : 0,
          background: "color-mix(in srgb, var(--fg) 9%, transparent)",
          boxShadow: "inset 0 1px 0 var(--glass-highlight)",
        }}
      />
      {TABS.map((t) => {
        const on = active === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`relative z-10 ${variant === "pill" && t.href === "/pricing" ? "hidden lg:inline-flex" : "inline-flex"} shrink-0 items-center justify-center whitespace-nowrap rounded-full font-medium transition-colors duration-200 ${
              variant === "pill" ? "h-9 px-4 text-sm" : "h-10 px-3 text-sm"
            } ${on ? "text-fg" : "text-muted hover:text-fg"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}

export default function TopNav() {
  const path = usePathname() ?? "";
  if (path.startsWith("/login") || path.startsWith("/admin")) return null;
  const active = activeTab(path);

  return (
    <header className="sticky top-0 z-40">
      <BrowseStyles />
      <div
        className="glass-strong !rounded-none !border-x-0 !border-t-0"
        style={{ boxShadow: "0 1px 0 var(--glass-border), 0 12px 28px -20px rgb(0 0 0 / 0.5)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-10">
          <Link href="/" aria-label="TaleStream home" className="font-display flex shrink-0 items-baseline py-3 text-[1.4rem] leading-none tracking-[-0.035em]">
            <span className="font-semibold">Tale</span>
            <span className="font-light">Stream</span>
            <span aria-hidden className="ml-0.5 size-[5px] rounded-full bg-accent" />
          </Link>

          <nav aria-label="Browse" className="hidden md:block">
            <Tabs active={active} variant="pill" />
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/explore"
              aria-label="Search"
              className="glass-pill hidden h-11 items-center gap-2.5 pl-3.5 pr-5 text-sm text-muted transition-colors hover:bg-[var(--glass-hover)] hover:text-fg xl:inline-flex"
            >
              <Search size={17} aria-hidden /> Search stories
            </Link>
            <Link
              href="/explore"
              aria-label="Search"
              className="icon-btn glass-pill !hidden sm:!inline-flex xl:!hidden"
            >
              <Search size={19} />
            </Link>
            <LanguageMenu />
            <ThemeToggle />
            <Link href="/my-profile" aria-label="My profile" className="icon-btn glass-pill">
              <User size={19} />
            </Link>
          </div>
        </div>

        <nav aria-label="Browse" className="mx-auto max-w-[1600px] pb-1 md:hidden">
          <Tabs active={active} variant="row" />
        </nav>
      </div>
    </header>
  );
}
