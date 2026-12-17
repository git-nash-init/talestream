import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import LibraryView from "../LibraryView";

export const metadata = { title: "My Library | TaleStream" };

export default function LibraryPage() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-10 pt-6 sm:px-6 md:pt-10 lg:px-10">
      <Link href="/my-profile" className="-ml-1.5 inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-muted transition-colors hover:text-fg">
        <ChevronLeft size={18} strokeWidth={1.75} /> My Space
      </Link>
      <h1 className="page-title mb-8 mt-4">My library</h1>
      <LibraryView />
    </div>
  );
}
