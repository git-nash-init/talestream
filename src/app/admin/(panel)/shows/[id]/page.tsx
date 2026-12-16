import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminShow, listAdminEpisodes, listAdminGenres } from "@/lib/db/admin";
import { PageHeader } from "@/components/admin/ui";
import ShowForm from "@/components/admin/ShowForm";
import EpisodeManager from "@/components/admin/EpisodeManager";
import PublishSwitch from "@/components/admin/PublishSwitch";

export const metadata: Metadata = { title: "Edit show" };

export default async function EditShowPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const showId = Number(id);
  if (!Number.isSafeInteger(showId) || showId < 1) notFound();

  const [show, episodes, genres] = await Promise.all([getAdminShow(showId), listAdminEpisodes(showId), listAdminGenres()]);
  if (!show) notFound();

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Shows", href: "/admin/shows" }, { label: show.title }]}
        title={show.title}
        subtitle={show.status === "published" ? "Live on the site." : "A draft. Viewers cannot see it yet."}
        actions={
          <>
            <a href="#episodes-title" className="btn btn-ghost">
              <ArrowDown size={18} aria-hidden /> Episodes
            </a>
            <span className="glass-pill inline-flex items-center px-4">
              <PublishSwitch kind="show" id={show.id} status={show.status} onText="Live on the site" offText="Draft" />
            </span>
          </>
        }
      />
      <ShowForm mode="edit" show={show} allGenres={genres.map((g) => g.name)} />
      <EpisodeManager showId={show.id} episodes={episodes} />
    </>
  );
}
