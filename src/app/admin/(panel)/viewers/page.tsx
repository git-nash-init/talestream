import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { listViewers } from "@/lib/db/admin";
import { PageHeader, Pager } from "@/components/admin/ui";
import SearchFilterBar from "@/components/admin/SearchFilterBar";
import ViewersTable from "@/components/admin/ViewersTable";
import { firstParam, pageParam, plural } from "@/components/admin/format";

export const metadata: Metadata = { title: "Viewers" };

const PAGE_SIZE = 25;

export default async function ViewersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = firstParam(sp.q).slice(0, 100);
  const subRaw = firstParam(sp.subscribed);
  const subscribed = subRaw === "yes" ? true : subRaw === "no" ? false : undefined;
  const page = pageParam(sp.page);
  const { items, total } = await listViewers({ q, subscriber: subscribed, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Viewers" }]}
        title="Viewers"
        subtitle={`${plural(total, "person", "people")}${q || subRaw ? " match" : " signed in so far"}. People who pay on the site are subscribed automatically. Use the switch to give someone free access, or to end it.`}
      />
      <div className="mb-4">
        <SearchFilterBar
          placeholder="Search by name or email"
          filters={[
            {
              param: "subscribed",
              label: "Filter by plan",
              options: [
                { value: "", label: "Everyone" },
                { value: "yes", label: "Subscribers" },
                { value: "no", label: "Not subscribed" },
              ],
            },
          ]}
        />
      </div>
      <ViewersTable viewers={items} filtered={!!(q || subRaw)} />
      <Pager basePath="/admin/viewers" params={{ q: q || undefined, subscribed: subRaw === "yes" || subRaw === "no" ? subRaw : undefined }} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
