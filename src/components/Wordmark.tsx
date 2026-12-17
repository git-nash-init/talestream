/** The TaleStream symbol: a cinema ticket with a poster T and the play sign cut into its stem. Master files are in public/brand. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1040 1040" aria-hidden className={`size-[1.15em] shrink-0 ${className}`}>
      <path className="fill-[var(--brand)]" d="M30 0H1010A30 30 0 0 1 1040 30V430A90 90 0 0 0 1040 610V1010A30 30 0 0 1 1010 1040H30A30 30 0 0 1 0 1010V610A90 90 0 0 0 0 430V30A30 30 0 0 1 30 0Z" />
      <path className="fill-[var(--brand-ink)]" d="M170 190H870V480H828C816 400 776 362 670 362V770H760V850H280V770H370V362C264 362 224 400 212 480H170Z" />
      <path className="fill-[var(--brand)]" d="M446 460 616 570 446 680Z" />
    </svg>
  );
}

/** The TaleStream logo: the symbol, then the name in the poster face with its red full stop. */
export default function Wordmark({ className = "text-[1.75rem]", markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.35em] font-display leading-none ${className}`}>
      <BrandMark className={markClassName} />
      <span>
        TaleStream<span className="text-accent">.</span>
      </span>
    </span>
  );
}
