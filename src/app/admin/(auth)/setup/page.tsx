import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyAdmin } from "@/lib/auth/admin";
import { SetupForm } from "@/components/admin/AuthForms";

export const metadata: Metadata = { title: "Set up admin" };

export default function SetupPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <SetupGate />
    </Suspense>
  );
}

/** Only reachable while no admin exists; afterwards it sends people to the sign-in page. */
async function SetupGate() {
  await connection(); // reads the database: must render per request, never at build time
  if (await hasAnyAdmin()) redirect("/admin/login");
  return <SetupForm />;
}

function FormSkeleton() {
  return (
    <div className="panel space-y-5 p-6 md:p-8" aria-busy aria-label="Loading">
      <div className="skeleton h-8 w-48" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-11 w-full" />
    </div>
  );
}
