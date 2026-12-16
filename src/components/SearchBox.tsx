"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Clock, Search, X } from "lucide-react";
import ShowCard from "./ShowCard";
import Lottie from "./SeeAll/SafeLottie";
import BrowseStyles from "./SeeAll/BrowseStyles";
import { GRID_CLASS } from "./SortableGrid";
import type { Show } from "@/lib/types";

type ResultShow = Show & { coverUrl?: string | null };

const RECENT_KEY = "ts:recent-searches";
const MAX_RECENT = 8;

/** Themed chips (e.g. "Betrayal") map to the genres that best fit them. */
const TOPIC_GENRES: Record<string, string[]> = {
  betrayal: ["Thriller", "Drama", "Crime"],
  "power & ambition": ["Business", "Drama", "Career"],
  "hidden identity": ["Thriller", "Drama", "Romance"],
  "forbidden love": ["Romance", "Drama"],
  underdog: ["Motivation", "Career", "Business"],
  supernatural: ["Horror", "Fantasy"],
  "family & drama": ["Family Drama", "Drama"],
};
const STOP = new Set(["and", "the", "a", "of", "&"]);

async function fetchShows(q: string, signal: AbortSignal): Promise<ResultShow[]> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error("search failed");
  const json = (await res.json()) as { shows?: ResultShow[] };
  return Array.isArray(json.shows) ? json.shows : [];
}

/** Direct search first; then themed topics; then per-word matching for multi-word queries. */
async function runSearch(q: string, signal: AbortSignal): Promise<ResultShow[]> {
  const direct = await fetchShows(q, signal);
  if (direct.length) return direct;
  const t = q.trim().toLowerCase();
  if (!t) return [];
  const genres = TOPIC_GENRES[t];
  if (genres) {
    const lists = await Promise.all(genres.map((g) => fetchShows(g, signal)));
    const seen = new Map<string, ResultShow>();
    for (const list of lists) for (const s of list) seen.set(s.slug, s);
    return [...seen.values()].sort((a, b) => b.plays - a.plays);
  }
  const words = t.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
  if (words.length < 2) return [];
  const lists = await Promise.all(words.map((w) => fetchShows(w, signal)));
  const scored = new Map<string, { show: ResultShow; hits: number }>();
  for (const list of lists) {
    for (const s of list) {
      const e = scored.get(s.slug) ?? { show: s, hits: 0 };
      e.hits += 1;
      scored.set(s.slug, e);
    }
  }
  return [...scored.values()].sort((a, b) => b.hits - a.hits || b.show.plays - a.show.plays).map((e) => e.show);
}

function readRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

type Status = "idle" | "loading" | "done" | "error";

/**
 * Explore search: a sticky glass field, debounced live results from /api/search, recent searches.
 * `children` (the browse shelves) render only while the query is empty.
 */
export default function SearchBox({
  initialQuery = "",
  children,
  trending = [],
  suggestions = [],
}: {
  initialQuery?: string;
  children?: ReactNode;
  /** shown under "no results" */
  trending?: ResultShow[];
  /** chips shown under "no results" */
  suggestions?: string[];
}) {
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [recents, setRecents] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>(initialQuery.trim() ? "loading" : "idle");
  const [results, setResults] = useState<ResultShow[]>([]);
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const saveRecent = useCallback((q: string) => {
    const t = q.trim();
    if (t.length < 2) return;
    setRecents((prev) => {
      const next = [t, ...prev.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    setRecents(readRecents());
    if (initialQuery.trim()) saveRecent(initialQuery);
  }, [initialQuery, saveRecent]);

  // debounce typing
  useEffect(() => {
    const id = setTimeout(() => setQuery(input), 250);
    return () => clearTimeout(id);
  }, [input]);

  // keep the URL shareable without triggering a server render
  useEffect(() => {
    try {
      const url = query.trim() ? `/explore?q=${encodeURIComponent(query.trim())}` : "/explore";
      window.history.replaceState(window.history.state, "", url);
    } catch {}
  }, [query]);

  // fetch
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setStatus("idle");
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    setStatus("loading");
    runSearch(q, ctrl.signal)
      .then((r) => {
        setResults(r);
        setStatus("done");
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setStatus("error");
      });
    return () => ctrl.abort();
  }, [query, attempt]);

  const clearRecents = () => {
    setRecents([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {}
  };
  const removeRecent = (r: string) => {
    setRecents((prev) => {
      const next = prev.filter((x) => x !== r);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const pick = (q: string) => {
    setInput(q);
    setQuery(q);
    saveRecent(q);
    inputRef.current?.focus();
  };

  const active = query.trim().length > 0;
  const pending = input !== query || status === "loading";

  return (
    <div>
      <BrowseStyles />
      <div className="sticky top-[var(--topnav-h,4rem)] z-30 bg-gradient-to-b from-bg via-bg/85 to-transparent px-4 pb-4 pt-3 sm:px-6 lg:px-10">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(input);
            saveRecent(input);
          }}
          className="glass-input ts-search mx-auto flex h-14 max-w-3xl items-center gap-3 !rounded-full pl-4 pr-2"
        >
          <span className="grid size-6 shrink-0 place-items-center text-muted" aria-hidden>
            {pending && active ? <Lottie name="loading-ring" className="block size-6" /> : <Search size={20} />}
          </span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search stories, genres, moods"
            aria-label="Search"
            autoComplete="off"
            enterKeyHint="search"
            inputMode="search"
            className="ts-bare min-w-0 flex-1 text-base placeholder:text-muted"
          />
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setInput("");
              setQuery("");
              inputRef.current?.focus();
            }}
            className={`icon-btn transition-[opacity,transform] duration-200 ${input ? "scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"}`}
            tabIndex={input ? 0 : -1}
          >
            <X size={18} />
          </button>
        </form>
      </div>

      {active ? (
        <section className="mx-auto w-full max-w-[1600px] px-4 pb-10 sm:px-6 lg:px-10" aria-live="polite">
          {status === "error" ? (
            <div className="fade-up mx-auto max-w-md py-14 text-center">
              <h2 className="font-display text-2xl font-medium tracking-[-0.02em]">Search did not load</h2>
              <p className="mt-2 text-[15px] text-muted">Check your connection and try again.</p>
              <button type="button" className="btn btn-ghost mt-5" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            </div>
          ) : pending ? (
            <>
              <div className="skeleton mb-5 h-7 w-56" />
              <div className={GRID_CLASS}>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="skeleton aspect-[2/3] w-full !rounded-[var(--r-md)]" />
                ))}
              </div>
            </>
          ) : results.length ? (
            <div onClickCapture={() => saveRecent(query)}>
              <h2 className="font-display mb-5 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em]">
                <span className="tabular-nums">{results.length}</span> {results.length === 1 ? "result" : "results"} for &ldquo;{query.trim()}&rdquo;
              </h2>
              <div className={GRID_CLASS}>
                {results.map((s, i) => (
                  <div key={s.slug} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                    <ShowCard show={s} className="w-full" blur />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="fade-up">
              <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
                <div className="glass grid size-28 place-items-center !rounded-full">
                  <Lottie name="empty-headphones" className="block size-20" />
                </div>
                <h2 className="font-display mt-5 text-2xl font-medium tracking-[-0.02em]">Nothing for &ldquo;{query.trim()}&rdquo;</h2>
                <p className="mt-2 text-[15px] text-muted">Check the spelling, or start from something people search for often.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {suggestions.slice(0, 6).map((m) => (
                    <button key={m} type="button" onClick={() => pick(m)} className="ts-chip">
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {trending.length > 0 && (
                <>
                  <h3 className="font-display mb-4 text-xl font-semibold tracking-[-0.02em]">Playing a lot right now</h3>
                  <div className={GRID_CLASS}>
                    {trending.slice(0, 6).map((s) => (
                      <ShowCard key={s.slug} show={s} className="w-full" blur />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {recents.length > 0 && (
            <section className="fade-up mx-auto w-full max-w-[1600px] px-4 pt-1 sm:px-6 lg:px-10" aria-label="Recent searches">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em]">Recent</h2>
                <button type="button" onClick={clearRecents} className="-mr-2 inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-fg">
                  Clear all
                </button>
              </div>
              <ul className="flex flex-wrap gap-2">
                {recents.map((r) => (
                  <li key={r} className="ts-chip !pr-1">
                    <Clock size={13} className="text-muted" aria-hidden />
                    <button type="button" onClick={() => pick(r)} className="min-h-8">
                      {r}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${r}`}
                      onClick={() => removeRecent(r)}
                      className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:text-fg"
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {children}
        </>
      )}
    </div>
  );
}
