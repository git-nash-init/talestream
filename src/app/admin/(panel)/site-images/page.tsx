import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminSiteImages } from "@/lib/db/admin";
import { PageHeader } from "@/components/admin/ui";
import SiteImagesManager from "@/components/admin/SiteImagesManager";

export const metadata: Metadata = { title: "Site images" };

export default async function SiteImagesPage() {
  await requireAdmin();
  const images = await listAdminSiteImages();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Site images" }]}
        title="Site images"
        subtitle="Change the banners across the site. Show covers are on each show's page, genre pictures are on the Genres page."
      />
      <SiteImagesManager images={images} />
    </>
  );
}
