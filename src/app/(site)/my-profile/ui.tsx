"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Lottie from "@/components/Player/SafeLottie";

/** Sliding on/off switch (44px tall hit area, 28px visual) */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="group grid min-h-11 min-w-14 shrink-0 place-items-center"
    >
      <span className={`relative block h-7 w-12 rounded-full transition-colors duration-200 ${checked ? "bg-accent" : "bg-fg/20"}`}>
        <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-[var(--bg-solid)] shadow transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`} />
      </span>
    </button>
  );
}

/** Segmented tabs built from chips; scrolls sideways on narrow phones */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          data-active={value === t.id}
          onClick={() => onChange(t.id)}
          className="chip shrink-0 !min-h-11 gap-2 whitespace-nowrap !px-4 text-[15px]"
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Designed empty state: Lottie headphones + one line of what's missing + an optional way out */
export function EmptyState({
  title,
  sub,
  cta,
  compact = false,
}: {
  title: string;
  sub: string;
  cta?: { href: string; label: string };
  compact?: boolean;
}) {
  return (
    <div className={`fade-up flex flex-col items-center text-center ${compact ? "py-6" : "py-10"}`}>
      <Lottie name="empty-headphones" className={`block [&>div]:h-full [&>div]:w-full ${compact ? "h-24 w-24" : "h-32 w-32"}`} />
      <p className="font-display mt-2 text-xl font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-[15px] leading-relaxed text-muted">{sub}</p>
      {cta && (
        <Link href={cta.href} className="btn btn-primary mt-5">
          {cta.label}
        </Link>
      )}
    </div>
  );
}

/** Tiny toast: call show(msg); render <>{node}</> somewhere */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (m: string) => {
    clearTimeout(timer.current);
    setMsg(m);
    requestAnimationFrame(() => setVisible(true));
    timer.current = setTimeout(() => setVisible(false), 2800);
  };

  const node = (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 bottom-28 z-[110] flex justify-center px-4 transition-[opacity,transform] duration-300 md:bottom-8 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
    >
      <div className="glass-strong !rounded-full px-5 py-3 text-sm font-medium">{msg}</div>
    </div>
  );
  return { show, node };
}

/** localStorage helpers (safe on server / blocked storage) */
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
