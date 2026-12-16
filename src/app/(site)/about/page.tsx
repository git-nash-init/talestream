import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About | TaleStream",
  description: "What TaleStream is, and what is still in progress.",
};

export default function AboutPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          About TaleStream
        </h1>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            TaleStream brings audiobooks, audio series, short video shows and one-minute bytes into
            one catalogue. You can browse without an account. Sign in with Google to keep your likes,
            saves and your place in each show.
          </p>
          <p>
            Some titles here are sample entries used while the catalogue is being built. Their names,
            artwork and descriptions do not refer to real releases.
          </p>
        </div>
      </article>
    </main>
  );
}
