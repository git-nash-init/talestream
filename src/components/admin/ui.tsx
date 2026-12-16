/* Server-safe presentational pieces shared by the admin pages (no hooks, no event handlers). */
import Link from "next/link";
import { ChevronLeft, ChevronRight, Film, Headphones, ImageIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface Crumb {
  label: string;
  href?: string;
}

export function PageHeader({
  crumbs = [],
  title,
  subtitle,
  actions,
  root = false,
}: {
  crumbs?: Crumb[];
  /** the dashboard itself: no breadcrumb trail */
  root?: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="adm-in mb-6 pt-2 md:mb-8 md:pt-6">
      {!root && (
      <nav aria-label="Breadcrumb" className="mb-2">
        <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm text-muted">
          <li>
            <Link href="/admin" className="inline-flex min-h-8 items-center rounded px-1 hover:text-fg">
              Dashboard
            </Link>
          </li>
          {crumbs.map((c, i) => (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
              <ChevronRight size={14} aria-hidden className="shrink-0 opacity-60" />
              {c.href ? (
                <Link href={c.href} className="inline-flex min-h-8 items-center rounded px-1 hover:text-fg">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="max-w-[60vw] truncate px-1 text-fg">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.6rem,3.6vw,2.5rem)] leading-[1.1]">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-[65ch] text-[0.9375rem] text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 px-5 py-10 sm:items-center sm:text-center md:py-14">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-muted">{icon}</span>
      <h2 className="font-display text-xl">{title}</h2>
      {body && <p className="max-w-[48ch] text-[0.9375rem] text-muted">{body}</p>}
      {action && <div className="mt-1 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function StatusPill({ status, liveLabel = "Live" }: { status: "draft" | "published"; liveLabel?: string }) {
  return status === "published" ? (
    <span className="inline-flex items-center rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">{liveLabel}</span>
  ) : (
    <span className="inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-muted">Draft</span>
  );
}

/** Thumbnail for a media file: the image itself, or an icon for audio / video. */
export function MediaThumb({
  kind,
  src,
  className = "h-12 w-12",
}: {
  kind: "audio" | "video" | "image";
  src?: string | null;
  className?: string;
}) {
  if (kind === "image" && src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" loading="lazy" decoding="async" className={`${className} shrink-0 rounded-[var(--r-sm)] border border-border object-cover`} />
    );
  }
  const Icon = kind === "audio" ? Headphones : kind === "video" ? Film : ImageIcon;
  return (
    <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-[var(--r-sm)] border border-border bg-surface text-muted`}>
      <Icon size={20} aria-hidden />
    </span>
  );
}

/** Previous / next links that keep the other search params. */
export function Pager({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const linkCls = "btn btn-ghost !min-h-[44px] !px-4";
  return (
    <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className={linkCls}>
          <ChevronLeft size={18} aria-hidden /> Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="tabular-nums text-muted">
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} className={linkCls}>
          Next <ChevronRight size={18} aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Loading placeholders that match the page layout. */
export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <ul className="adm-list" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 p-4">
          <div className="skeleton h-12 w-12 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-2/3" />
            <div className="skeleton h-3 w-1/3" />
          </div>
          <div className="skeleton hidden h-8 w-24 sm:block" />
        </li>
      ))}
    </ul>
  );
}
