"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Info, Trash2, TriangleAlert, X } from "lucide-react";

/* ------------------------------------------------------------------ toasts */

type ToastKind = "success" | "error" | "info";
interface ToastItem { id: number; kind: ToastKind; text: string }
interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
  info: (text: string) => void;
}

/* ------------------------------------------------------------------ confirm dialog */

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** destructive actions get a warning icon */
  danger?: boolean;
}
type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ToastCtx = createContext<ToastApi | null>(null);
const ConfirmCtx = createContext<ConfirmFn | null>(null);

export function useToast(): ToastApi {
  const t = useContext(ToastCtx);
  if (!t) throw new Error("useToast must be used inside AdminProviders");
  return t;
}
export function useConfirm(): ConfirmFn {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error("useConfirm must be used inside AdminProviders");
  return c;
}

export default function AdminProviders({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const push = useCallback((kind: ToastKind, text: string) => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 4000);
  }, []);
  const toast = useMemo<ToastApi>(
    () => ({ success: (t) => push("success", t), error: (t) => push("error", t), info: (t) => push("info", t) }),
    [push],
  );
  const confirm = useCallback<ConfirmFn>((opts) => new Promise<boolean>((resolve) => setDialog({ ...opts, resolve })), []);

  const close = (v: boolean) => {
    dialog?.resolve(v);
    setDialog(null);
  };

  // While the panel is open: stop the page behind it from scrolling, and keep keyboard focus out of the public site chrome.
  useEffect(() => {
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    const touched = new Set<Element>();
    const mark = () => {
      const root = document.querySelector(".adm-root");
      const main = root?.closest("main");
      const body = document.body;
      for (const el of Array.from(body.children)) {
        if (el === main || el.contains(root ?? null) || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
        if (!el.hasAttribute("inert")) {
          el.setAttribute("inert", "");
          touched.add(el);
        }
      }
    };
    mark();
    const obs = new MutationObserver(mark);
    obs.observe(document.body, { childList: true });
    return () => {
      obs.disconnect();
      html.style.overflow = prevOverflow;
      touched.forEach((el) => el.removeAttribute("inert"));
    };
  }, []);

  return (
    <ToastCtx.Provider value={toast}>
      <ConfirmCtx.Provider value={confirm}>
        {children}

        <div
          className="pointer-events-none fixed inset-x-3 bottom-24 z-[90] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className="adm-sheet glass-strong pointer-events-auto flex w-full max-w-sm items-start gap-3 !rounded-[var(--r-md)] px-4 py-3 text-sm md:w-auto md:min-w-72"
            >
              {t.kind === "success" ? (
                <CircleCheck size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              ) : t.kind === "error" ? (
                <CircleAlert size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              ) : (
                <Info size={20} className="mt-0.5 shrink-0 text-muted" aria-hidden />
              )}
              <p className="min-w-0 flex-1 break-words leading-snug">{t.text}</p>
              <button
                type="button"
                className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-fg"
                aria-label="Dismiss message"
                onClick={() => setToasts((x) => x.filter((i) => i.id !== t.id))}
              >
                <X size={16} aria-hidden />
              </button>
            </div>
          ))}
        </div>

        {dialog && <ConfirmDialog opts={dialog} onClose={close} />}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

function ConfirmDialog({ opts, onClose }: { opts: ConfirmOptions; onClose: (v: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, []);

  return (
    <div className="adm-fade fixed inset-0 z-[85] flex items-end justify-center bg-bg/70 p-0 md:items-center md:p-6" onClick={() => onClose(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="adm-confirm-title"
        aria-describedby={opts.body ? "adm-confirm-body" : undefined}
        onClick={(e) => e.stopPropagation()}
        className="adm-sheet glass-strong w-full max-w-md !rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:!rounded-b-[var(--r-lg)] md:p-6"
      >
        <div className="flex items-start gap-3">
          {opts.danger && (
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <TriangleAlert size={20} aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <h2 id="adm-confirm-title" className="font-display text-xl leading-snug">
              {opts.title}
            </h2>
            {opts.body && (
              <p id="adm-confirm-body" className="mt-1.5 text-[0.9375rem] text-muted">
                {opts.body}
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" className="btn btn-ghost" onClick={() => onClose(false)}>
            {opts.cancelLabel ?? "Cancel"}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onClose(true)}>
            {opts.danger && <Trash2 size={18} aria-hidden />}
            {opts.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
