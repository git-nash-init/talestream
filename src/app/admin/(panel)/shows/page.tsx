import type { Metadata } from "next";
import Link from "next/link";
import { Clapperboard, Pencil, Plus, SearchX } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminShows } from "@/lib/db/admin";
import { EmptyState, PageHeader, Pager } from "@/components/admin/ui";
import SearchFilterBar from "@/components/admin/SearchFilterBar";
import PublishSwitch from "@/components/admin/PublishSwitch";
import { firstParam, pageParam, plural } from "@/components/admin/format";
import { kindLabel } from "@/components/admin/types";

export const metadata: Metadata = { title: "Shows" };

const PAGE_SIZE = 20;

export default async function ShowsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = firstParam(sp.q).slice(0, 100);
  const statusRaw = firstParam(sp.status);
  const status = statusRaw === "published" || statusRaw === "draft" ? statusRaw : "";
  const page = pageParam(sp.page);
  const { items, total } = await listAdminShows({ q, status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const filtered = !!(q || status);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Shows" }]}
        title="Shows"
        subtitle={total ? `${plural(total, "show")}${filtered ? " match" : ""}. Switch a show to Live when it is ready for viewers.` : undefined}
        actions={
          <Link href="/admin/shows/new" className="btn btn-primary">
            <Plus size={18} aria-hidden /> New show
          </Link>
        }
      />

      <div className="mb-4">
        <SearchFilterBar
          placeholder="Search shows by title"
          filters={[
            {
              param: "status",
              label: "Filter by status",
              options: [
                { value: "", label: "All" },
                { value: "published", label: "Live" },
                { value: "draft", label: "Drafts" },
              ],
            },
          ]}
        />
      </div>

      <div className="glass overflow-hidden">
        {items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={<SearchX size={22} aria-hidden />}
              title="No shows match"
              body="Try a different word, or clear the filters."
              action={
                <Link href="/admin/shows" className="btn btn-ghost">
                  Clear filters
                </Link>
              }
            />
          ) : (
            <EmptyState
              icon={<Clapperboard size={22} aria-hidden />}
              title="You have no shows yet"
              body="Create your first show, then drop in the audio or video files for its episodes."
              action={
                <Link href="/admin/shows/new" className="btn btn-primary">
                  <Plus size={18} aria-hidden /> New show
                </Link>
              }
            />
          )
        ) : (
          <>
            <div className="hidden border-b border-border px-4 py-2.5 text-[0.8125rem] font-semibold text-muted md:grid md:grid-cols-[minmax(0,1fr)_9rem_7rem_auto] md:gap-4" aria-hidden>
              <span>Show</span>
              <span>Kind</span>
              <span>Episodes</span>
              <span className="w-[10.5rem] text-right">Status</span>
            </div>
            <ul className="adm-list">
              {items.map((s) => (
                <li key={s.id} className="px-3 py-3 md:px-4">
                  <div className="flex flex-col gap-1 md:grid md:grid-cols-[minmax(0,1fr)_9rem_7rem_auto] md:items-center md:gap-4">
                    <Link href={`/admin/shows/${s.id}`} className="group flex min-w-0 items-center gap-3 rounded-[var(--r-sm)]">
                      {s.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.coverUrl} alt="" loading="lazy" decoding="async" className="aspect-[2/3] w-11 shrink-0 rounded-[var(--r-sm)] border border-border object-cover" />
                      ) : (
                        <span className="inline-flex aspect-[2/3] w-11 shrink-0 items-center justify-center rounded-[var(--r-sm)] border border-border bg-surface text-muted">
                          <Clapperboard size={18} aria-hidden />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:underline">{s.title}</span>
                        <span className="block truncate text-[0.8125rem] text-muted">/{s.slug}</span>
                        <span className="block text-[0.8125rem] text-muted md:hidden">
                          {kindLabel(s.kind)} · {s.language} · {plural(s.episodeCount, "episode")}
                        </span>
                      </span>
                    </Link>
                    <p className="hidden text-sm md:block">
                      {kindLabel(s.kind)}
                      <span className="block text-[0.8125rem] text-muted">{s.language}</span>
                    </p>
                    <p className="hidden text-sm tabular-nums md:block">
                      {s.episodeCount}
                      <span className="block text-[0.8125rem] text-muted">{s.publishedEpisodes} live</span>
                    </p>
                    <div className="flex items-center justify-between gap-3 pl-14 md:w-[10.5rem] md:justify-end md:pl-0">
                      <PublishSwitch kind="show" id={s.id} status={s.status} />
                      <Link href={`/admin/shows/${s.id}`} className="icon-btn text-muted hover:text-fg" aria-label={`Edit ${s.title}`}>
                        <Pencil size={18} aria-hidden />
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <Pager basePath="/admin/shows" params={{ q: q || undefined, status: status || undefined }} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
