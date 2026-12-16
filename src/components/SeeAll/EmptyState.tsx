import Link from "next/link";
import type { ReactNode } from "react";
import Lottie from "./SafeLottie";

/** Designed empty state. The Lottie degrades to an empty glass disc if the animation file is missing. */
export default function EmptyState({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <div className="fade-up mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <div className="glass grid size-32 place-items-center !rounded-full">
        <Lottie name="empty-headphones" className="block size-24" />
      </div>
      <h2 className="font-display mt-6 text-2xl font-medium tracking-[-0.02em]">{title}</h2>
      {hint && <p className="mt-2 text-[15px] text-muted">{hint}</p>}
      {action && (
        <Link href={action.href} className="btn btn-primary mt-6">
          {action.label}
        </Link>
      )}
      {children}
    </div>
  );
}
