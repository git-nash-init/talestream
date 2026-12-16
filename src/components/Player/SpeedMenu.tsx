"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Gauge } from "lucide-react";
import { SPEEDS } from "./store";

const label = (s: number) => (s === 1 ? "Normal" : `${s}x`);

/**
 * Playback speed. Phones get a bottom sheet with 52px rows; larger screens get a small popover
 * anchored to the button. Rendered in a portal so the glass control panel can't trap it.
 */
export default function SpeedMenu({
  rate,
  onChange,
  className = "",
  iconOnly = false,
}: {
  rate: number;
  onChange: (r: number) => void;
  className?: string;
  /** minimal floating variant: just the rate ("1x"), no gauge icon */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ right: number; bottom: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);

  const toggle = () => {
    if (!open && btn.current && window.matchMedia("(min-width: 640px)").matches) {
      const r = btn.current.getBoundingClientRect();
      setAnchor({ right: window.innerWidth - r.right, bottom: window.innerHeight - r.top + 8 });
    } else if (!open) setAnchor(null);
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  const sheet =
    open && typeof document !== "undefined"
      ? createPortal(
          <div className="fixed inset-0 z-[90]" role="presentation">
            <div className="ts-fade absolute inset-0 bg-black/45 sm:bg-transparent" onClick={() => setOpen(false)} />
            <div
              role="menu"
              aria-label="Playback speed"
              style={anchor ? { right: anchor.right, bottom: anchor.bottom } : undefined}
              className={`glass-strong ts-sheet-up !absolute inset-x-0 bottom-0 !rounded-b-none p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:w-40 sm:!rounded-[var(--r-md)] sm:p-1.5 ${
                anchor ? "" : "sm:bottom-24 sm:right-6"
              }`}
            >
              <span aria-hidden className="mx-auto mb-2 mt-1 block h-1 w-10 rounded-full bg-fg/20 sm:hidden" />
              <p className="px-3 pb-1 text-sm font-medium text-muted sm:hidden">Playback speed</p>
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="menuitemradio"
                  aria-checked={s === rate}
                  autoFocus={s === rate}
                  onClick={() => {
                    onChange(s);
                    setOpen(false);
                  }}
                  className={`flex min-h-[52px] w-full items-center justify-between rounded-[var(--r-sm)] px-4 text-base tabular-nums outline-none transition-colors duration-200 focus-visible:bg-[var(--glass-hover)] active:bg-[var(--glass-hover)] sm:min-h-10 sm:px-3 sm:text-sm [@media(hover:hover)]:hover:bg-[var(--glass-hover)] ${
                    s === rate ? "font-semibold text-accent" : "text-fg"
                  }`}
                >
                  {label(s)}
                  {s === rate && <Check size={18} strokeWidth={2} />}
                </button>
              ))}
            </div>
          </div>,
          // in fullscreen only the fullscreen element (and its children) is visible
          document.fullscreenElement ?? document.body,
        )
      : null;

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Playback speed, ${rate}x`}
        onClick={toggle}
        className={`icon-btn gap-1.5 !px-3 text-sm font-semibold tabular-nums ${className}`}
      >
        {!iconOnly && <Gauge size={18} strokeWidth={1.75} />} {rate}x
      </button>
      {sheet}
    </>
  );
}
