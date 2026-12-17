import type { ReactNode } from "react";

/** Layout for pages made of words: the title in poster type on the left, the text in one readable column beside it. */
export default function TextPage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div className="fade-up mx-auto grid w-full max-w-[1600px] gap-8 px-4 py-10 sm:px-6 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16 lg:px-10">
      <header className="lg:sticky lg:top-[calc(var(--topnav-h,4rem)+4rem)] lg:self-start">
        <h1 className="page-title">{title}</h1>
        {intro && <p className="mt-4 max-w-[40ch] text-lg leading-relaxed text-muted">{intro}</p>}
      </header>
      <div className="min-w-0 max-w-[44rem] lg:pt-3">{children}</div>
    </div>
  );
}

/** Plain paragraphs. */
export function Prose({ children }: { children: ReactNode }) {
  return <div className="space-y-5 text-lg leading-relaxed">{children}</div>;
}
