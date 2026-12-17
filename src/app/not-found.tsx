import type { Metadata } from "next";
import Link from "next/link";
import NotFoundView from "@/components/NotFoundView";
import Wordmark from "@/components/Wordmark";

export const metadata: Metadata = { title: "Page not found | TaleStream" };

// Addresses that match no route render outside (site)/layout.tsx, so this page brings its own small header.
export default function NotFound() {
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center px-4 sm:px-6 lg:px-10">
          <Link href="/" aria-label="TaleStream home">
            <Wordmark />
          </Link>
        </div>
      </header>
      <main className="on-hoard grid flex-1">
        <NotFoundView />
      </main>
    </>
  );
}
