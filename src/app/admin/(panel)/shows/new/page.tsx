import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminGenres } from "@/lib/db/admin";
import { PageHeader } from "@/components/admin/ui";
import ShowForm from "@/components/admin/ShowForm";

export const metadata: Metadata = { title: "New show" };

export default async function NewShowPage() {
  await requireAdmin();
  const genres = await listAdminGenres();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Shows", href: "/admin/shows" }, { label: "New show" }]}
        title="New show"
        subtitle="Start with the basics. You will add the cover and episodes on the next screen."
      />
      <ShowForm mode="new" allGenres={genres.map((g) => g.name)} />
    </>
  );
}
