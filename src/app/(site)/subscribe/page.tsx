import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { paymentsEnabled } from "@/lib/payments/easebuzz";
import PlanPicker from "./PlanPicker";

export const metadata: Metadata = { title: "Premium | TaleStream" };

export default function SubscribePage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <Plans />
    </Suspense>
  );
}

async function Plans() {
  await connection(); // the keys are read when the page is opened, not when the site is built
  return <PlanPicker enabled={paymentsEnabled()} />;
}
