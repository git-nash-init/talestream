import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 max-w-lg">
      <div className="glass p-6 md:p-8">
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-muted">
          <SearchX size={24} aria-hidden />
        </span>
        <h1 className="font-display text-2xl">We could not find that</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">It may have been deleted, or the link is not quite right.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/admin/shows" className="btn btn-primary">
            Go to Shows
          </Link>
          <Link href="/admin" className="btn btn-ghost">
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
