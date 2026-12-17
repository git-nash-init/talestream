import Link from "next/link";
import type { ReactNode } from "react";
import Lottie from "./SafeLottie";

/** Designed empty state. The picture is decoration: without it the words stand alone. */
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
      <Lottie name="empty-headphones" className="block size-28" />
      <h2 className="mt-4 text-[2rem]">{title}</h2>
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
