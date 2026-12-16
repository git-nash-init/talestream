import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminGenres } from "@/lib/db/admin";
import { PageHeader } from "@/components/admin/ui";
import GenresManager from "@/components/admin/GenresManager";

export const metadata: Metadata = { title: "Genres" };

export default async function GenresPage() {
  await requireAdmin();
  const genres = await listAdminGenres();
  return (
    <>
      <PageHeader crumbs={[{ label: "Genres" }]} title="Genres" subtitle="The labels viewers browse by. Tag each show with a few from its edit page." />
      <GenresManager genres={genres} />
    </>
  );
}
