"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, Smile } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/my-profile", label: "My Space", Icon: Smile },
];

export default function BottomNav() {
  const path = usePathname();
  if (path.startsWith("/login") || path.startsWith("/watch")) return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-border bg-black/95 py-2 backdrop-blur md:hidden">
      {ITEMS.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 text-xs transition-all active:scale-90 ${active ? "text-white" : "text-muted hover:text-white"}`}>
            <Icon size={24} className={active ? "text-accent" : ""} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
