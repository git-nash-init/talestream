"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, ExternalLink, Images, LayoutDashboard, Library, LogOut, Menu, Tags, Users, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { logoutAction } from "@/app/admin/actions";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/shows", label: "Shows", icon: Clapperboard },
  { href: "/admin/media", label: "Media", icon: Library },
  { href: "/admin/genres", label: "Genres", icon: Tags },
  { href: "/admin/site-images", label: "Site images", icon: Images },
  { href: "/admin/viewers", label: "Viewers", icon: Users },
];
const TABS = NAV.slice(0, 3);

const isActive = (path: string, n: NavItem) => (n.exact ? path === n.href : path === n.href || path.startsWith(`${n.href}/`));

function Brand() {
  return (
    <Link href="/admin" className="flex min-h-11 items-baseline gap-2 rounded px-1">
      <span className="font-display text-xl leading-none">TaleStream</span>
      <span className="text-sm text-muted">Admin</span>
    </Link>
  );
}

function SignOut({ className = "" }: { className?: string }) {
  return (
    <form action={logoutAction}>
      <button type="submit" className={`flex min-h-11 w-full items-center gap-3 rounded-[var(--r-sm)] px-3 text-left text-[0.9375rem] text-muted hover:bg-[var(--glass-hover)] hover:text-fg ${className}`}>
        <LogOut size={19} aria-hidden /> Sign out
      </button>
    </form>
  );
}

export default function AdminShell({ email, role, children }: { email: string; role: "owner" | "editor"; children: React.ReactNode }) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [seenPath, setSeenPath] = useState(path);
  const scroller = useRef<HTMLDivElement>(null);

  if (path !== seenPath) {
    setSeenPath(path);
    setDrawer(false);
  }
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [path]);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <div className="flex h-full">
      <a href="#admin-content" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">
        Skip to content
      </a>

      {/* desktop sidebar */}
      <aside className="glass-strong m-3 mr-0 hidden w-60 shrink-0 flex-col p-3 md:flex" aria-label="Admin">
        <div className="px-2 pb-3 pt-2">
          <Brand />
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Sections">
          {NAV.map((n) => {
            const active = isActive(path, n);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[var(--r-sm)] px-3 text-[0.9375rem] font-medium transition-colors ${
                  active ? "bg-accent/15 text-accent" : "text-fg hover:bg-[var(--glass-hover)]"
                }`}
              >
                <Icon size={19} aria-hidden /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 space-y-1 border-t border-border pt-3">
          <Link href="/" target="_blank" className="flex min-h-11 items-center gap-3 rounded-[var(--r-sm)] px-3 text-[0.9375rem] text-muted hover:bg-[var(--glass-hover)] hover:text-fg">
            <ExternalLink size={19} aria-hidden /> View the site
          </Link>
          <SignOut />
          <div className="flex items-center justify-between gap-2 px-1 pt-2">
            <div className="min-w-0 px-2">
              <p className="truncate text-sm" title={email}>
                {email}
              </p>
              <p className="text-xs text-muted">{role === "owner" ? "Owner" : "Editor"}</p>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* content */}
      <div ref={scroller} className="adm-scroll relative min-w-0 flex-1 overflow-y-auto">
        <div className="glass-strong sticky top-0 z-20 flex min-h-14 items-center justify-between !rounded-none border-x-0 border-t-0 px-4 pt-safe md:hidden">
          <Brand />
          <ThemeToggle />
        </div>
        <div id="admin-content" className="mx-auto w-full max-w-6xl px-4 pb-36 md:px-8 md:pb-12">
          {children}
        </div>
      </div>

      {/* phone tab bar */}
      <nav
        aria-label="Admin sections"
        className="glass-strong fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 !rounded-b-none px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
      >
        {TABS.map((n) => {
          const active = isActive(path, n);
          const Icon = n.icon;
          return (
            <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className="adm-tab flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl text-[0.6875rem] font-semibold text-muted">
              <span className="adm-tab-pill inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors">
                <Icon size={20} aria-hidden />
              </span>
              {n.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-haspopup="dialog"
          aria-expanded={drawer}
          className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl text-[0.6875rem] font-semibold text-muted"
        >
          <span className="inline-flex h-7 w-12 items-center justify-center rounded-full">
            <Menu size={20} aria-hidden />
          </span>
          More
        </button>
      </nav>

      {drawer && (
        <div className="adm-fade fixed inset-0 z-[70] flex items-end bg-bg/70 md:hidden" onClick={() => setDrawer(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(e) => e.stopPropagation()}
            className="adm-sheet glass-strong w-full !rounded-b-none p-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{email}</p>
                <p className="text-xs text-muted">{role === "owner" ? "Owner" : "Editor"}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close menu" onClick={() => setDrawer(false)}>
                <X size={20} aria-hidden />
              </button>
            </div>
            <nav className="flex flex-col" aria-label="All sections">
              {NAV.map((n) => {
                const active = isActive(path, n);
                const Icon = n.icon;
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-[var(--r-sm)] px-3 font-medium ${active ? "bg-accent/15 text-accent" : "hover:bg-[var(--glass-hover)]"}`}
                  >
                    <Icon size={20} aria-hidden /> {n.label}
                  </Link>
                );
              })}
              <Link href="/" target="_blank" className="flex min-h-12 items-center gap-3 rounded-[var(--r-sm)] px-3 text-muted hover:bg-[var(--glass-hover)] hover:text-fg">
                <ExternalLink size={20} aria-hidden /> View the site
              </Link>
              <SignOut className="!min-h-12" />
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
