"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

/** Designed error state used by the admin error boundaries. */
export default function ErrorView({ error, reset, backHref = "/admin" }: { error: Error & { digest?: string }; reset: () => void; backHref?: string }) {
  useEffect(() => {
    console.error("[admin]", error);
  }, [error]);
  return (
    <div className="mx-auto mt-16 max-w-lg" role="alert">
      <div className="glass p-6 md:p-8">
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent/15 text-accent">
          <TriangleAlert size={24} aria-hidden />
        </span>
        <h1 className="font-display text-2xl">This page did not load</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">
          Nothing you saved was lost. This is usually a short database hiccup or a lost connection. If it keeps happening, check that the database settings on the server are correct.
        </p>
        {error.digest && <p className="mt-2 text-xs tabular-nums text-muted">Reference: {error.digest}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={reset}>
            <RotateCw size={18} aria-hidden /> Try again
          </button>
          <Link href={backHref} className="btn btn-ghost">
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
