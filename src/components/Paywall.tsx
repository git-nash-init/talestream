"use client";
import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { ModalShell } from "./ParentalLock";

// Only what exists today: paid episodes open with a plan.
const PERKS = ["Every episode of every show opens", "Your place is kept on every device you sign in on"];

/** Sheet shown when a locked episode is tapped: bottom sheet on phones, centered on larger screens. */
export default function Paywall({ open, onClose, showTitle }: { open: boolean; onClose: () => void; showTitle: string }) {
  return (
    <ModalShell open={open} onClose={onClose} label="Premium episode">
      <div className="text-left">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--surface-2)]">
          <Lock size={22} strokeWidth={1.75} />
        </span>
        <h2 className="font-display mt-4 text-[1.65rem] font-semibold leading-tight">The next part of the story is on Premium</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          The first episodes of <span className="text-fg">{showTitle}</span> are free. Later ones open with a plan.
        </p>

        <ul className="mt-5 space-y-3 text-[15px]">
          {PERKS.map((p) => (
            <li key={p} className="flex items-start gap-3">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[var(--accent-ink)]">
                <Check size={12} strokeWidth={3} />
              </span>
              {p}
            </li>
          ))}
        </ul>

        <Link href="/subscribe" onClick={onClose} className="btn btn-primary mt-6 w-full !min-h-[52px]">
          See plans
        </Link>
        <button type="button" onClick={onClose} className="btn btn-ghost mt-2 w-full">
          Not now
        </button>
      </div>
    </ModalShell>
  );
}
