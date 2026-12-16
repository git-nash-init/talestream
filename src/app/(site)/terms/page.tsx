import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms and conditions | TaleStream",
  description: "The terms for using TaleStream.",
};

export default function TermsPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Terms and conditions
        </h1>
        <p className="mt-3 text-sm text-muted">Placeholder. These terms are not binding yet.</p>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            Titles, artwork and descriptions on the site may be sample material. Do not treat them as
            real releases.
          </p>
          <p>
            The final terms will cover accounts, acceptable use, content rights and paid access.
          </p>
        </div>
      </article>
    </main>
  );
}
