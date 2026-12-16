"use client";
import { useState } from "react";

/** Show description: three lines on phones with a More toggle, full text from md up. */
export default function Synopsis({ text, className = "" }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 150;
  return (
    <div className={className}>
      <p className={`max-w-[65ch] text-[15px] leading-[1.65] text-muted md:text-base ${open ? "" : "line-clamp-3 md:line-clamp-none"}`}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-fg underline decoration-fg/30 underline-offset-4 md:hidden"
        >
          {open ? "Show less" : "More"}
        </button>
      )}
    </div>
  );
}
