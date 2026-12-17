"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Search, X } from "lucide-react";
import { LIMITS } from "./types";

export interface FilterGroup {
  param: string;
  label: string;
  options: { value: string; label: string }[];
}

/** Search box + chip filters that live in the URL, so results are shareable and survive a refresh. */
export default function SearchFilterBar({
  placeholder = "Search",
  filters = [],
  searchParam = "q",
}: {
  placeholder?: string;
  filters?: FilterGroup[];
  searchParam?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const urlQ = sp.get(searchParam) ?? "";
  const [q, setQ] = useState(urlQ);
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ);
  const [pending, start] = useTransition();
  const timer = useRef<number | undefined>(undefined);

  // keep the box in step when the URL changes from somewhere else (back button, clear filters)
  if (seenUrlQ !== urlQ) {
    setSeenUrlQ(urlQ);
    setQ(urlQ);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const push = (next: URLSearchParams) => {
    next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const onSearch = (value: string) => {
    setQ(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      if (value.trim()) next.set(searchParam, value.trim());
      else next.delete(searchParam);
      push(next);
    }, 300);
  };

  const setFilter = (param: string, value: string) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(param, value);
    else next.delete(param);
    push(next);
  };

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <div className="relative min-w-0 flex-1 md:max-w-md">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={LIMITS.search}
          className="field adm-input !pl-10 !pr-10"
        />
        {pending ? (
          <LoaderCircle size={16} aria-hidden className="adm-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
        ) : (
          q && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onSearch("")}
              className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[var(--r-sm)] text-muted hover:text-fg"
            >
              <X size={16} aria-hidden />
            </button>
          )
        )}
      </div>
      {filters.map((f) => {
        const current = sp.get(f.param) ?? "";
        return (
          <div key={f.param} role="group" aria-label={f.label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
            {f.options.map((o) => (
              <button
                key={o.value}
                type="button"
                className="chip shrink-0"
                data-active={current === o.value}
                aria-pressed={current === o.value}
                onClick={() => setFilter(f.param, o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
