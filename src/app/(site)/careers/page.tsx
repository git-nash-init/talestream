import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Careers | TaleStream",
  description: "Careers at TaleStream.",
};

export default function CareersPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Careers
        </h1>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            When roles open, they will be listed here with a short description of the work and how to
            apply.
          </p>
        </div>

        <div className="mt-10 border-t border-border pt-6">
          <h2 className="font-display text-xl font-semibold text-fg">No open roles right now</h2>
          <p className="mt-2 text-sm text-muted">Check back later. No sample listings are shown.</p>
        </div>
      </article>
    </main>
  );
}
