import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Cog, HardDrive, Plus, Upload } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminStats } from "@/lib/db/admin";
import { EmptyState, MediaThumb, PageHeader } from "@/components/admin/ui";
import AutoRefresh from "@/components/admin/AutoRefresh";
import { PREPARE_EXPLAINER } from "@/components/admin/types";
import { formatBytes, plural, timeAgo } from "@/components/admin/format";
import { mediaUrl } from "@/lib/db/media";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requireAdmin();
  const s = await getAdminStats();

  const tiles = [
    { href: "/admin/shows", label: "Shows", value: s.shows, note: s.shows ? `${s.publishedShows} live` : "none yet" },
    { href: "/admin/shows", label: "Episodes", value: s.episodes, note: s.shows ? `across ${plural(s.shows, "show")}` : "add a show first" },
    { href: "/admin/media", label: "Files", value: s.mediaCount, note: formatBytes(s.storageBytes) },
    { href: "/admin/viewers", label: "Viewers", value: s.viewers, note: s.viewers ? `${s.subscribers} subscribed` : "nobody has signed in yet" },
  ];

  const total = s.storageBytes || 1;
  const parts = [
    { key: "audio", label: "Audio", bytes: s.storageByKind.audio, cls: "bg-accent" },
    { key: "video", label: "Video", bytes: s.storageByKind.video, cls: "bg-fg/70" },
    { key: "image", label: "Images", bytes: s.storageByKind.image, cls: "bg-muted/60" },
  ];

  const gettingStarted = s.shows === 0 || s.episodes === 0;
  const busy = s.processing.queued + s.processing.processing;

  return (
    <>
      <PageHeader
        root
        title="Dashboard"
        subtitle="What is on TaleStream right now, and the two things you will do most."
        actions={
          <>
            <Link href="/admin/shows/new" className="btn btn-primary">
              <Plus size={18} aria-hidden /> New show
            </Link>
            <Link href="/admin/media?upload=1" className="btn btn-ghost">
              <Upload size={18} aria-hidden /> Upload files
            </Link>
          </>
        }
      />

      <section aria-label="Totals" className="adm-in glass mb-6 grid grid-cols-2 overflow-hidden md:grid-cols-4">
        {tiles.map((t, i) => (
          <Link
            key={t.label}
            href={t.href}
            className={`group flex min-h-[7.5rem] flex-col justify-between p-4 transition-colors hover:bg-[var(--glass-hover)] md:p-5 ${
              i % 2 === 1 ? "border-l border-border" : ""
            } ${i >= 2 ? "border-t border-border md:border-t-0" : ""} ${i > 0 ? "md:border-l" : ""}`}
          >
            <span className="text-sm text-muted">{t.label}</span>
            <span className="font-display text-[clamp(2rem,4.4vw,3rem)] leading-none tabular-nums">{t.value.toLocaleString("en-IN")}</span>
            <span className="text-[0.8125rem] text-muted">{t.note}</span>
          </Link>
        ))}
      </section>

      {gettingStarted && (
        <section aria-labelledby="start-title" className="adm-in glass mb-6 p-5 md:p-6">
          <h2 id="start-title" className="font-display text-xl">
            {s.shows === 0 ? "Publish your first show" : "Add episodes to your show"}
          </h2>
          <ol className="mt-3 grid gap-3 text-[0.9375rem] md:grid-cols-[1.1fr_1fr_0.9fr]">
            <li className="flex gap-3">
              <span className="font-display text-2xl leading-none text-accent">1</span>
              <span>
                <strong>Create the show.</strong> A title, a short description and a cover is enough.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-2xl leading-none text-accent">2</span>
              <span>
                <strong>Drop in your files.</strong> Every audio or video file becomes an episode.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-2xl leading-none text-accent">3</span>
              <span>
                <strong>Switch it to Live.</strong> It appears on the site straight away.
              </span>
            </li>
          </ol>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="recent-title" className="adm-in glass overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4 md:px-5">
            <h2 id="recent-title" className="font-display text-xl">
              Latest uploads
            </h2>
            <Link href="/admin/media" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:underline">
              All files <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
          {s.recentUploads.length === 0 ? (
            <EmptyState
              icon={<Upload size={22} aria-hidden />}
              title="Nothing uploaded yet"
              body="Audio, video and cover images you upload will show up here."
              action={
                <Link href="/admin/media?upload=1" className="btn btn-primary">
                  Upload files
                </Link>
              }
            />
          ) : (
            <ul className="adm-list">
              {s.recentUploads.map((m) => (
                <li key={m.id}>
                  <Link href={`/admin/media?q=${encodeURIComponent(m.storedName)}`} className="flex min-h-[64px] items-center gap-3 px-4 py-2.5 hover:bg-[var(--glass-hover)] md:px-5">
                    <MediaThumb kind={m.kind} src={m.kind === "image" ? mediaUrl(m.id) : null} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{m.storedName}</span>
                      <span className="block text-[0.8125rem] tabular-nums text-muted">
                        {m.kind === "audio" ? "Audio" : m.kind === "video" ? "Video" : "Image"} · {formatBytes(m.sizeBytes)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[0.8125rem] text-muted">{timeAgo(m.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
        <section aria-labelledby="processing-title" className="adm-in glass p-4 md:p-5">
          <AutoRefresh active={busy > 0} />
          <h2 id="processing-title" className="flex items-center gap-2 font-display text-xl">
            <Cog size={20} aria-hidden className="text-muted" /> Video processing
          </h2>
          <p className="mt-1 text-[0.8125rem] text-muted">{PREPARE_EXPLAINER}</p>
          <dl className="mt-4 grid grid-cols-3 divide-x divide-border text-center">
            {[
              { label: "Queued", n: s.processing.queued, hot: false },
              { label: "Processing", n: s.processing.processing, hot: false },
              { label: "Failed", n: s.processing.failed, hot: s.processing.failed > 0 },
            ].map((c) => (
              <div key={c.label} className="flex flex-col-reverse px-2">
                <dt className="mt-1.5 text-[0.8125rem] text-muted">{c.label}</dt>
                <dd className={`font-display text-[clamp(1.75rem,3.4vw,2.4rem)] leading-none tabular-nums ${c.hot ? "text-accent" : ""}`}>{c.n.toLocaleString("en-IN")}</dd>
              </div>
            ))}
          </dl>
          <p role="status" className="mt-4 text-[0.9375rem]">
            {busy > 0
              ? `${plural(busy, "video")} being prepared. This card updates by itself.`
              : s.processing.failed > 0
                ? `${plural(s.processing.failed, "video")} could not be prepared. They still play as before.`
                : "Nothing is waiting. New videos start processing as soon as they are uploaded."}
          </p>
          {s.processing.failed > 0 && (
            <Link href="/admin/media?kind=video" className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:underline">
              Review failed videos <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </section>

        <section aria-labelledby="storage-title" className="adm-in glass p-4 md:p-5">
          <h2 id="storage-title" className="flex items-center gap-2 font-display text-xl">
            <HardDrive size={20} aria-hidden className="text-muted" /> Storage used
          </h2>
          <p className="mt-3 font-display text-[clamp(1.75rem,3.4vw,2.4rem)] leading-none tabular-nums">{formatBytes(s.storageBytes)}</p>
          <div
            className="mt-4 flex h-3 w-full overflow-hidden rounded-full border border-border bg-surface"
            role="img"
            aria-label={`Storage split: ${parts.map((p) => `${p.label} ${formatBytes(p.bytes)}`).join(", ")}`}
          >
            {s.storageBytes > 0 &&
              parts.map((p) => <span key={p.key} className={p.cls} style={{ width: `${(p.bytes / total) * 100}%` }} />)}
          </div>
          <ul className="mt-4 space-y-2 text-[0.9375rem]">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${p.cls}`} aria-hidden /> {p.label}
                </span>
                <span className="tabular-nums text-muted">{formatBytes(p.bytes)}</span>
              </li>
            ))}
          </ul>
          {s.derivedAudioBytes > 0 && (
            <p className="mt-3 text-[0.8125rem] text-muted">
              Includes {formatBytes(s.derivedAudioBytes)} of small audio-only copies made from your videos.
            </p>
          )}
          <p className="adm-hint mt-4">Files live on the server&apos;s disk, outside the website folder. Check your hosting plan for the total space you have.</p>
        </section>
        </div>
      </div>
    </>
  );
}
