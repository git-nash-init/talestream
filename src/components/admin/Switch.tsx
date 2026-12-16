"use client";

import { LoaderCircle } from "lucide-react";

/** Accessible on/off switch with a text label next to it (never colour alone). */
export default function Switch({
  checked,
  onChange,
  label,
  onText,
  offText,
  busy = false,
  disabled = false,
  className = "",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** accessible name, e.g. "Published" */
  label: string;
  onText?: string;
  offText?: string;
  busy?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const text = checked ? onText : offText;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!checked)}
      className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-full pr-1 disabled:opacity-60 ${className}`}
    >
      <span className="adm-switch" aria-checked={checked} aria-hidden />
      {busy ? (
        <LoaderCircle size={16} className="adm-spin text-muted" aria-hidden />
      ) : (
        text && <span className={`min-w-[2.6rem] text-sm font-semibold ${checked ? "text-fg" : "text-muted"}`}>{text}</span>
      )}
    </button>
  );
}
