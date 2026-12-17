import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import AdminShell from "@/components/admin/AdminShell";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <PanelFrame>{children}</PanelFrame>
    </Suspense>
  );
}

/** Reads the session cookie, so it must sit under Suspense (Cache Components). */
async function PanelFrame({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <AdminShell email={admin.email} role={admin.role}>
      {children}
    </AdminShell>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex h-full" aria-busy aria-label="Loading the admin panel">
      <div className="hidden w-60 shrink-0 flex-col gap-2 border-r border-border bg-surface p-4 md:flex">
        <div className="skeleton mb-4 h-7 w-32" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-11 w-full" />
        ))}
      </div>
      <div className="min-w-0 flex-1 px-4 pt-6 md:px-8 md:pt-10">
        <div className="skeleton mb-3 h-4 w-40" />
        <div className="skeleton mb-8 h-10 w-64" />
        <div className="skeleton h-64 w-full" />
      </div>
    </div>
  );
}
