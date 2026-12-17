"use client";

import { Switch as AstryxSwitch } from "@astryxdesign/core/Switch";

/** On/off switch with its state written next to it (never colour alone). */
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
    <span className={`inline-flex min-h-[44px] items-center gap-2.5 ${className}`}>
      <AstryxSwitch label={label} isLabelHidden value={checked} onChange={(next) => onChange(next)} isLoading={busy} isDisabled={disabled} />
      {text && (
        // the words are part of the tap target; the switch itself carries the name and keyboard focus
        <span aria-hidden onClick={() => !busy && !disabled && onChange(!checked)} className={`inline-flex min-h-[44px] min-w-[2.6rem] cursor-pointer items-center text-sm font-semibold ${checked ? "text-fg" : "text-muted"}`}>
          {text}
        </span>
      )}
    </span>
  );
}
