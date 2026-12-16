"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Lock, X } from "lucide-react";

/* ---------------------------------------------------------------------------
 * Parental lock storage helpers (localStorage for now).
 *   ts:parental -> "1" when lock is on
 *   ts:pin      -> salted SHA-256 hex of the 4-digit PIN
 * ------------------------------------------------------------------------- */
const PIN_KEY = "ts:pin";
const LOCK_KEY = "ts:parental";

async function hashPin(pin: string): Promise<string> {
  const text = `talestream:v1:${pin}`;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* fall through */
  }
  // Non-secure-context fallback (FNV-1a)
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv-${h.toString(16)}`;
}

export function isParentalLockOn(): boolean {
  try {
    return localStorage.getItem(LOCK_KEY) === "1" && !!localStorage.getItem(PIN_KEY);
  } catch {
    return false;
  }
}
export async function savePin(pin: string) {
  try {
    localStorage.setItem(PIN_KEY, await hashPin(pin));
    localStorage.setItem(LOCK_KEY, "1");
  } catch {
    /* storage unavailable */
  }
}
export async function verifyPin(pin: string): Promise<boolean> {
  try {
    const stored = localStorage.getItem(PIN_KEY);
    return !!stored && stored === (await hashPin(pin));
  } catch {
    return false;
  }
}
export function clearPin() {
  try {
    localStorage.removeItem(PIN_KEY);
    localStorage.removeItem(LOCK_KEY);
  } catch {
    /* storage unavailable */
  }
}

/* ---------------------------------------------------------------------------
 * ModalShell: spring-in dialog (bottom sheet on mobile, centered on desktop)
 * ------------------------------------------------------------------------- */
export function ModalShell({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 220);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted || typeof document === "undefined") return null;
  // portal: ancestors with backdrop-filter would otherwise become the containing block of this fixed layer
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={label}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/55 transition-opacity duration-200 sm:bg-black/45 ${shown ? "opacity-100" : "opacity-0"}`}
      />
      <div
        className={`glass-strong relative w-full max-w-md !rounded-b-none p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:!rounded-[var(--r-lg)] sm:pb-6 ${
          shown ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
        }`}
        style={{ transition: shown ? "transform .4s cubic-bezier(0.32,0.72,0,1), opacity .25s ease" : "transform .2s ease, opacity .2s ease" }}
      >
        <span aria-hidden className="mx-auto -mt-2 mb-4 block h-1 w-10 rounded-full bg-fg/20 sm:hidden" />
        <button aria-label="Close" onClick={onClose} className="icon-btn absolute right-3 top-3 text-muted hover:text-fg">
          <X size={18} strokeWidth={1.75} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------------------
 * ParentalLock: 4-digit PIN modal. mode "setup" = create + confirm, "verify" = check.
 * ------------------------------------------------------------------------- */
export default function ParentalLock({
  open,
  mode,
  onClose,
  onSuccess,
}: {
  open: boolean;
  mode: "setup" | "verify";
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [step, setStep] = useState<"enter" | "confirm">("enter");
  const [first, setFirst] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const boxesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setStep("enter");
      setFirst("");
      setValue("");
      setError("");
      const t = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(t);
    }
  }, [open]);

  const shake = useCallback(() => {
    boxesRef.current?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-10px)" },
        { transform: "translateX(9px)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(4px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 380, easing: "ease-out" },
    );
  }, []);

  const fail = useCallback(
    (msg: string) => {
      setError(msg);
      shake();
      setTimeout(() => setValue(""), 260);
    },
    [shake],
  );

  const complete = useCallback(
    async (pin: string) => {
      if (mode === "verify") {
        if (await verifyPin(pin)) onSuccess();
        else fail("Incorrect PIN. Try again.");
        return;
      }
      if (step === "enter") {
        setFirst(pin);
        setValue("");
        setStep("confirm");
        setError("");
        return;
      }
      if (pin === first) {
        await savePin(pin);
        onSuccess();
      } else {
        setStep("enter");
        setFirst("");
        fail("PINs did not match. Start again.");
      }
    },
    [mode, step, first, onSuccess, fail],
  );

  const onChange = (raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, 4);
    setValue(v);
    setError("");
    if (v.length === 4) setTimeout(() => void complete(v), 120);
  };

  const title =
    mode === "verify" ? "Enter your PIN" : step === "enter" ? "Create a 4-digit PIN" : "Confirm your PIN";
  const sub =
    mode === "verify"
      ? "Enter your PIN to turn off the Parental Lock."
      : step === "enter"
        ? "Kids-safe mode needs this PIN to be switched off."
        : "Type the same PIN once more.";

  return (
    <ModalShell open={open} onClose={onClose} label="Parental lock PIN">
      <div className="flex flex-col items-center text-center">
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-[var(--surface-2)] text-fg">
          <Lock size={22} strokeWidth={1.75} />
        </span>
        <h2 className="font-display text-2xl font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{sub}</p>

        <div ref={boxesRef} className="relative mt-6 flex gap-3" onClick={() => inputRef.current?.focus()}>
          {[0, 1, 2, 3].map((i) => {
            const filled = i < value.length;
            const active = i === value.length;
            return (
              <div
                key={i}
                className={`glass-input grid h-14 w-12 place-items-center !rounded-[var(--r-sm)] text-2xl font-semibold transition-[border-color,transform] duration-200 ${
                  error ? "!border-accent" : active ? "!border-fg" : filled ? "!border-accent" : ""
                }`}
              >
                <span className={`transition-transform duration-150 ${filled ? "scale-100" : "scale-0"}`}>•</span>
              </div>
            );
          })}
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]*"
            maxLength={4}
            aria-label="4-digit PIN"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        <p className={`mt-3 h-5 text-sm text-accent transition-opacity ${error ? "opacity-100" : "opacity-0"}`} role="alert">
          {error}
        </p>

        <button onClick={onClose} className="btn btn-ghost mt-3 w-full">
          Cancel
        </button>
      </div>
    </ModalShell>
  );
}
