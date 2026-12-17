import "./admin.css";
import type { Metadata } from "next";
import AdminProviders from "@/components/admin/AdminProviders";
import AdminTheme from "@/components/admin/AdminTheme";

export const metadata: Metadata = {
  title: { default: "Admin | TaleStream", template: "%s | TaleStream Admin" },
  robots: { index: false, follow: false },
};

/**
 * The admin panel is a full-screen layer. The root layout still renders the public nav, footer and
 * bottom bar underneath; `.adm-root` (fixed, above them) covers them and AdminProviders makes them inert.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminTheme>
      <AdminProviders>
        <div className="adm-root">{children}</div>
      </AdminProviders>
    </AdminTheme>
  );
}
