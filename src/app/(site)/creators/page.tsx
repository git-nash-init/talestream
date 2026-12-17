import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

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
    <TextPage title="Creator studio">
        <Prose>
          <p>
            Creator uploads are handled by the TaleStream team for now. This page sets out the steps
            we expect to support once creator tools are built.
          </p>
        </Prose>

        <ol className="mt-10 divide-y divide-border border-t border-border">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4 py-5">
              <span className="font-display w-10 shrink-0 text-[2.5rem] leading-none text-accent" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h2 className="font-sans text-lg font-semibold">{step.title}</h2>
                <p className="mt-1 leading-relaxed text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </TextPage>
  );
}
