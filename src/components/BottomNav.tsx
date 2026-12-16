"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, User } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/my-profile", label: "My Space", Icon: User },
];

const HOME_PREFIXES = ["/popular", "/audio-books", "/originals", "/new-hot", "/tv", "/bytes"];
const EXPLORE_PREFIXES = ["/explore", "/genre", "/language", "/see-all"];

function activeIndex(path: string): number {
  if (path === "/" || HOME_PREFIXES.some((p) => path.startsWith(p))) return 0;
  if (EXPLORE_PREFIXES.some((p) => path.startsWith(p))) return 1;
  if (path.startsWith("/my-profile")) return 2;
  return -1;
}

/** Phone-only glass tab bar. Floats above the home indicator; the active tab gets a sliding glass chip. */
export default function BottomNav() {
  const path = usePathname() ?? "";
  if (path.startsWith("/login") || path.startsWith("/watch") || path.startsWith("/admin")) return null;
  const active = activeIndex(path);

  return (
    <nav
      aria-label="Primary"
      className="glass-strong !fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 grid h-14 grid-cols-3 !rounded-full p-1 md:hidden"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full border border-border transition-[transform,opacity] duration-[350ms] ease-[var(--ease)]"
        style={{
          transform: `translateX(${Math.max(active, 0) * 100}%)`,
          opacity: active < 0 ? 0 : 1,
          background: "color-mix(in srgb, var(--fg) 9%, transparent)",
          boxShadow: "inset 0 1px 0 var(--glass-highlight)",
        }}
      />
      {ITEMS.map(({ href, label, Icon }, i) => {
        const on = i === active;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition-colors duration-200 active:scale-95 ${
              on ? "text-fg" : "text-muted"
            }`}
          >
            <Icon size={21} strokeWidth={on ? 2.1 : 1.75} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
