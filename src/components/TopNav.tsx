"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Search, User } from "lucide-react";
import LanguageMenu from "./LanguageMenu";
import ThemeToggle from "./ThemeToggle";
import Wordmark from "./Wordmark";
import BrowseStyles from "./SeeAll/BrowseStyles";

const TABS = [
  { href: "/popular", label: "Popular" },
  { href: "/originals", label: "Originals" },
  { href: "/new-hot", label: "New & Hot" },
  { href: "/pricing", label: "Pricing" },
];

function activeTab(path: string): string | null {
  if (path === "/" || path.startsWith("/popular")) return "/popular";
  return TABS.find((t) => path.startsWith(t.href))?.href ?? null;
}

/** The sections, as plain words; the one you are in is underlined in red. */
function Tabs({ active, phone = false }: { active: string | null; phone?: boolean }) {
  const row = useRef<HTMLDivElement>(null);

  // keep the active tab in view in the scrolling phone row
  useEffect(() => {
    if (phone) row.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active, phone]);

  return (
    <div ref={row} className={phone ? "no-scrollbar flex gap-6 overflow-x-auto px-3 sm:gap-8 sm:px-4" : "flex gap-6 xl:gap-8"}>
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={`tab ${phone ? "!min-h-11" : "!min-h-16"}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

/**
 * Scrolling down slides the header away so the page has the whole screen; any scroll up brings it back.
 * It stays while something in it has keyboard focus, and near the top of the page.
 */
function useAwayOnScroll(header: React.RefObject<HTMLElement | null>, path: string) {
  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      const away = y > last && y > 240 && !header.current?.querySelector(":focus-visible");
      last = y;
      if (away) root.dataset.nav = "away";
      else delete root.dataset.nav;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      delete root.dataset.nav;
    };
  }, [header, path]);
}

export default function TopNav() {
  const path = usePathname() ?? "";
  const header = useRef<HTMLElement>(null);
  useAwayOnScroll(header, path);
  if (path.startsWith("/login") || path.startsWith("/admin")) return null;
  const active = activeTab(path);

  return (
    <header
      ref={header}
      onFocus={() => delete document.documentElement.dataset.nav}
      className="pointer-events-none sticky top-0 z-40 px-2 pt-2 transition-transform duration-300 ease-[var(--ease)] sm:px-3 [[data-nav=away]_&]:-translate-y-[calc(100%+1rem)]"
    >
      <BrowseStyles />
      <div className="glass pointer-events-auto mx-auto max-w-[1600px]">
      <div className="flex h-14 items-center gap-2 pl-3 pr-1 sm:px-4 lg:h-16 lg:gap-8 lg:px-6 xl:gap-10">
        <Link href="/" aria-label="TaleStream home" className="flex min-h-11 shrink-0 items-center">
          <Wordmark className="text-2xl min-[400px]:text-[1.75rem]" markClassName="max-[359px]:hidden" />
        </Link>

        <nav aria-label="Browse" className="max-lg:hidden">
          <Tabs active={active} />
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/explore"
            aria-label="Search"
            className="mr-2 hidden h-11 w-56 items-center gap-2.5 rounded-[var(--r-sm)] border border-line px-3 text-[15px] text-muted transition-colors hover:border-fg hover:text-fg xl:inline-flex"
          >
            <Search size={18} aria-hidden /> Search stories
          </Link>
          <Link href="/explore" aria-label="Search" className="icon-btn max-sm:!hidden xl:!hidden">
            <Search size={20} />
          </Link>
          <LanguageMenu />
          <ThemeToggle />
          <Link href="/my-profile" aria-label="My profile" className="icon-btn">
            <User size={20} />
          </Link>
        </div>
      </div>

      <nav aria-label="Browse" className="lg:hidden">
        <Tabs active={active} phone />
      </nav>
      </div>
    </header>
  );
}
