import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth/session";
import { hasAnyAdmin } from "@/lib/auth/admin";
import { LoginForm } from "@/components/admin/AuthForms";
import { firstParam } from "@/components/admin/format";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginGate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const rawNext = firstParam(sp.next);
  const next = rawNext.startsWith("/admin") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext.slice(0, 300) : "";
  if (!(await hasAnyAdmin())) redirect("/admin/setup");
  if (await getAdmin()) redirect(next || "/admin");
  return <LoginForm next={next} />;
}

function FormSkeleton() {
  return (
    <div className="glass space-y-5 p-6 md:p-8" aria-busy aria-label="Loading">
      <div className="skeleton h-8 w-32" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-11 w-full" />
    </div>
  );
}
