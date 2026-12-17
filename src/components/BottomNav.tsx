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

/** Phone-only tab bar, fixed to the bottom edge. The current tab carries a red bar on its top edge. */
export default function BottomNav() {
  const path = usePathname() ?? "";
  if (path.startsWith("/login") || path.startsWith("/watch") || path.startsWith("/admin")) return null;
  const active = activeIndex(path);

  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
      {ITEMS.map(({ href, label, Icon }, i) => {
        const on = i === active;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[13px] font-medium transition-colors duration-200 ${on ? "text-fg" : "text-muted"}`}
          >
            {on && <span aria-hidden className="absolute inset-x-6 -top-px h-[3px] bg-accent" />}
            <Icon size={21} strokeWidth={on ? 2.25 : 1.75} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
