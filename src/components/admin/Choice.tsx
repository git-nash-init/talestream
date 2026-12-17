"use client";

import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";

/** Pick one of a few options, e.g. Free or Paid. */
export default function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** accessible name of the group */
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <SegmentedControl label={label} value={value} onChange={(v) => onChange(v as T)}>
      {options.map((o) => (
        <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
      ))}
    </SegmentedControl>
  );
}
