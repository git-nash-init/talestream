"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Languages } from "lucide-react";
import { LANGUAGES } from "@/lib/data";
import BrowseStyles from "./SeeAll/BrowseStyles";

type Lang = (typeof LANGUAGES)[number];

const STORAGE_KEY = "ts:language";
export const LANGUAGE_EVENT = "talestream:language";

const NATIVE: Record<Lang, string> = {
  Hindi: "हिंदी",
  English: "English",
  Marathi: "मराठी",
  Bengali: "বাংলা",
  Telugu: "తెలుగు",
  Tamil: "தமிழ்",
  Malayalam: "മലയാളം",
};

/**
 * Language picker. A popover on tablets and desktops, a bottom sheet on phones.
 * The list is portalled to <body> so it can use real glass (a backdrop-filter parent would flatten it).
 * The choice persists in localStorage and is broadcast via a window event.
 */
export default function LanguageMenu({ onChange }: { onChange?: (lang: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>("Hindi");
  const [wide, setWide] = useState(true);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
      if (saved && (LANGUAGES as readonly string[]).includes(saved)) setLang(saved);
    } catch {}
  }, []);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) btnRef.current?.focus();
  };

  const toggle = () => {
    if (open) return close();
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
    setWide(window.innerWidth >= 640);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const onResize = () => setOpen(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const choose = (l: Lang) => {
    setLang(l);
    close(true);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {}
    window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: l }));
    onChange?.(l);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <>
      <BrowseStyles />
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Language: ${lang}. Change`}
        onClick={toggle}
        className="glass-pill inline-flex h-11 items-center justify-center gap-1.5 px-3 text-sm font-medium transition-colors hover:bg-[var(--glass-hover)] max-sm:w-11 max-sm:px-0"
      >
        <Languages size={19} className="sm:hidden" aria-hidden />
        <span className="hidden leading-[1.65] sm:inline">{NATIVE[lang]}</span>
        <ChevronDown size={14} aria-hidden className={`hidden transition-transform duration-200 sm:block ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        createPortal(
          <>
            <div className={`ts-fade fixed inset-0 z-[60] ${wide ? "" : "bg-black/45"}`} onClick={() => close()} aria-hidden />
            <div
              ref={menuRef}
              role="menu"
              aria-label="Choose language"
              onKeyDown={onKeyDown}
              className={`glass-strong !fixed z-[61] ${
                wide ? "ts-pop w-60 p-1.5" : "ts-sheet inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] p-2"
              }`}
              style={wide ? { top: pos.top, right: pos.right } : undefined}
            >
              {!wide && <p className="px-3 pb-1 pt-2 text-sm text-muted">Choose language</p>}
              {LANGUAGES.map((l) => {
                const on = l === lang;
                return (
                  <button
                    key={l}
                    type="button"
                    role="menuitemradio"
                    aria-checked={on}
                    onClick={() => choose(l)}
                    className={`flex min-h-11 w-full items-center justify-between rounded-[10px] px-3 text-left text-[15px] transition-colors hover:bg-[var(--glass-hover)] ${
                      on ? "font-semibold text-accent" : ""
                    }`}
                  >
                    <span className="leading-[1.65]">
                      {NATIVE[l]}
                      {NATIVE[l] !== l && <span className="ml-2 text-xs font-normal text-muted">{l}</span>}
                    </span>
                    {on && <Check size={16} aria-hidden />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
