"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, ChevronDown, User } from "lucide-react";

const TABS = [
  { href: "/popular", label: "Popular" },
  { href: "/audio-books", label: "Audiobooks" },
  { href: "/originals", label: "Originals" },
  { href: "/new-hot", label: "New & Hot" },
];

export default function TopNav() {
  const path = usePathname();
  if (path.startsWith("/login")) return null;
  return (
    <header className="sticky top-0 z-40 bg-black/90 backdrop-blur">
      <div className="flex items-center justify-between px-4 py-3 md:px-8">
        <Link href="/" className="text-2xl font-extrabold tracking-tight transition-transform hover:scale-105">
          t<span className="text-accent">.</span>
        </Link>
        <nav className="hidden gap-8 md:flex">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} data-active={path === t.href || (t.href === "/popular" && path === "/")} className="hover-underline font-semibold text-muted transition-colors hover:text-fg data-[active=true]:text-accent">
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/explore" aria-label="Search" className="icon-btn"><Search size={20} /></Link>
          <button className="btn btn-ghost !px-4 !py-1.5 text-sm">हिंदी <ChevronDown size={14} /></button>
          <Link href="/my-profile" aria-label="Profile" className="icon-btn !bg-accent/90"><User size={18} /></Link>
        </div>
      </div>
      <nav className="no-scrollbar flex justify-center gap-6 overflow-x-auto px-4 pb-2 md:hidden">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} data-active={path === t.href || (t.href === "/popular" && path === "/")} className="hover-underline whitespace-nowrap text-sm font-semibold text-muted data-[active=true]:text-accent">
            {t.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
