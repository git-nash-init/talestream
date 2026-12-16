import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import LibraryView from "../LibraryView";

export const metadata = { title: "My Library | TaleStream" };

export default function LibraryPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-4 md:px-8 md:pt-8">
      <Link href="/my-profile" className="btn btn-ghost !min-h-11 !gap-1 !px-3 text-sm">
        <ChevronLeft size={18} strokeWidth={1.75} /> My Space
      </Link>
      <h1 className="font-display mb-5 mt-4 text-[clamp(1.75rem,4.5vw,2.75rem)] font-semibold tracking-[-0.02em]">My library</h1>
      <LibraryView />
    </div>
  );
}
