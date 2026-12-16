import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Creator studio | TaleStream",
  description: "How creators will bring titles to TaleStream.",
};

const steps = [
  {
    title: "Prepare your title",
    body: "Write a short synopsis and choose cover art.",
  },
  {
    title: "Check the preview",
    body: "See how the card looks on a shelf at phone and desktop sizes.",
  },
  {
    title: "Publish",
    body: "Nothing can be published from this page yet.",
  },
];

export default function CreatorsPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Creator studio
        </h1>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            Creator uploads are handled by the TaleStream team for now. This page sets out the steps
            we expect to support once creator tools are built.
          </p>
        </div>

        <ol className="mt-10 divide-y divide-border border-t border-border">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4 py-5">
              <span className="font-display text-2xl font-semibold tabular-nums text-accent" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h2 className="font-semibold text-fg">{step.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </article>
    </main>
  );
}
