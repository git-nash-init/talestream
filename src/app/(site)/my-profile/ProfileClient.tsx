"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Crown, Download, Library, LogOut, Play, Settings, ShieldCheck } from "lucide-react";
import Cover, { coverBackground } from "@/components/Player/Cover";
import ParentalLock, { clearPin, isParentalLockOn } from "@/components/ParentalLock";
import { formatTime, LANGUAGES } from "@/lib/data";
import { getContinueWatching, getLibrary, PROGRESS_EVENT } from "@/lib/progress";
import { useViewer } from "@/lib/useViewer";
import type { ProgressEntry } from "@/lib/types";
import type { ResolvedShow } from "./actions";
import LibraryView from "./LibraryView";
import { EmptyState, Tabs, Toggle, readJSON, useToast, writeJSON } from "./ui";
import { useResolved } from "./useResolved";

type TabId = "library" | "history" | "downloads" | "settings";
type Prefs = { language: string; autoplay: boolean; speed: number };
const DEFAULT_PREFS: Prefs = { language: "Hindi", autoplay: true, speed: 1 };
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

const hashHue = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);

function Avatar({ name, src, size = 80 }: { name: string; src: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const box = { width: size, height: size };
  if (src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" style={box} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-full object-cover shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]" />
    );
  }
  return (
    <div
      aria-hidden
      style={{ ...box, fontSize: size * 0.42, background: coverBackground(hashHue(name)) }}
      className="font-display grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]"
    >
      {(Array.from(name.trim())[0] ?? "T").toLocaleUpperCase()}
    </div>
  );
}

function useProgressList() {
  const [list, setList] = useState<ProgressEntry[] | null>(null);
  useEffect(() => {
    const read = () => {
      try {
        setList(getContinueWatching());
      } catch {
        setList([]);
      }
    };
    read();
    window.addEventListener(PROGRESS_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return list;
}

function ContinueCard({ entry, r }: { entry: ProgressEntry; r: ResolvedShow }) {
  const total = r.episode?.durationSec ?? r.show.episodeMinutes * 60;
  const pct = Math.min(100, Math.max(2, (entry.positionSec / total) * 100));
  const left = Math.max(0, total - entry.positionSec);
  return (
    <Link
      href={`/watch/${r.show.slug}?episode=${entry.episode}`}
      className="group flex w-[19rem] shrink-0 snap-start items-center gap-3.5 rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--surface)] p-2.5 pr-3.5 transition-colors duration-200 [@media(hover:hover)]:hover:bg-[var(--glass-hover)]"
    >
      <Cover show={r.show} ratio="3 / 4" rounded="rounded-[var(--r-md)]" className="w-16 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{r.show.title}</span>
        <span className="mt-0.5 block truncate text-[13px] tabular-nums text-muted">
          Episode {entry.episode} · {formatTime(left)} left
        </span>
        <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-fg/15">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </span>
      </span>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-[var(--accent-ink)] transition-transform duration-200 group-active:scale-90">
        <Play size={17} fill="currentColor" className="translate-x-px" />
      </span>
    </Link>
  );
}

function HistoryRow({ entry, r }: { entry: ProgressEntry; r: ResolvedShow }) {
  const total = r.episode?.durationSec ?? r.show.episodeMinutes * 60;
  const pct = Math.min(100, (entry.positionSec / total) * 100);
  return (
    <Link
      href={`/watch/${r.show.slug}?episode=${entry.episode}`}
      className="group flex min-h-[72px] items-center gap-3.5 rounded-[var(--r-md)] p-2 transition-colors duration-200 active:scale-[0.99] [@media(hover:hover)]:hover:bg-[var(--glass-hover)]"
    >
      <Cover show={r.show} ratio="3 / 4" rounded="rounded-[var(--r-sm)]" className="w-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{r.show.title}</span>
        <span className="block truncate text-[13px] text-muted">
          Episode {entry.episode}
          {r.episode ? `, ${r.episode.title}` : ""} · {new Date(entry.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
        </span>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-fg/15">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </span>
      </span>
      <Play size={16} strokeWidth={1.75} className="shrink-0 text-muted" />
    </Link>
  );
}

function SettingRow({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium">{title}</p>
        {sub && <p className="text-[14px] leading-snug text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export default function ProfileClient() {
  const router = useRouter();
  const { viewer, loading, signOut } = useViewer();
  const progress = useProgressList();
  const toast = useToast();

  const [tab, setTab] = useState<TabId>("library");
  const [locked, setLocked] = useState(false);
  const [pinMode, setPinMode] = useState<"setup" | "verify" | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [counts, setCounts] = useState({ saved: 0, liked: 0 });

  // device-only state (localStorage): has to be read after mount to avoid a hydration mismatch
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setLocked(isParentalLockOn());
    setPrefs({ ...DEFAULT_PREFS, ...readJSON<Partial<Prefs>>("ts:settings", {}) });
    const sync = () => setCounts({ saved: getLibrary("saved").length, liked: getLibrary("liked").length });
    sync();
    window.addEventListener("ts:library-change", sync);
    return () => window.removeEventListener("ts:library-change", sync);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const resolved = useResolved(progress ? progress.slice(0, 30).map((p) => ({ slug: p.showSlug, episode: p.episode })) : null);
  const rows = useMemo(
    () =>
      resolved && progress
        ? progress.flatMap((entry) => {
            const r = resolved.find((x) => x.show.slug === entry.showSlug);
            return r ? [{ entry, r }] : [];
          })
        : null,
    [resolved, progress],
  );

  const updatePrefs = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    writeJSON("ts:settings", next);
  };

  const onLockToggle = (v: boolean) => setPinMode(v ? "setup" : "verify");
  const onPinSuccess = useCallback(() => {
    if (pinMode === "setup") {
      setLocked(true);
      toast.show("Parental lock is on");
    } else {
      clearPin();
      setLocked(false);
      toast.show("Parental lock is off");
    }
    setPinMode(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinMode]);

  const doSignOut = async () => {
    try {
      await signOut();
    } catch {
      /* ignore */
    }
    router.replace("/login");
  };

  const tabs = [
    { id: "library" as const, label: "Library", icon: <Library size={17} strokeWidth={1.75} /> },
    { id: "history" as const, label: "History", icon: <Clock size={17} strokeWidth={1.75} /> },
    { id: "downloads" as const, label: "Downloads", icon: <Download size={17} strokeWidth={1.75} /> },
    { id: "settings" as const, label: "Settings", icon: <Settings size={17} strokeWidth={1.75} /> },
  ];

  const name = viewer?.name?.trim() || viewer?.email?.split("@")[0] || "Listener";

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-4 md:px-8 md:pt-8">
      {/* profile header: a glass panel over the page tint */}
      <section className="glass-strong fade-up relative overflow-hidden p-5 sm:p-7">
        {loading ? (
          <div className="flex items-center gap-5" aria-busy="true">
            <div className="skeleton h-20 w-20 !rounded-full" />
            <div className="flex-1">
              <div className="skeleton h-4 w-20" />
              <div className="skeleton mt-3 h-8 w-48" />
            </div>
          </div>
        ) : viewer ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Avatar name={name} src={viewer.avatarUrl} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm text-muted">My Space</p>
              <h1 className="font-display truncate text-[clamp(1.75rem,4.5vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em]">{name}</h1>
              {viewer.email && <p className="truncate text-[14px] text-muted">{viewer.email}</p>}
              <p className="mt-2 text-[14px] tabular-nums text-muted">
                {progress?.length ?? 0} in progress <span aria-hidden>·</span> {counts.saved} saved <span aria-hidden>·</span> {counts.liked} liked
              </p>
            </div>
            {viewer.isSubscriber ? (
              <span className="glass-pill inline-flex min-h-11 items-center gap-2 px-4 text-sm font-medium">
                <Crown size={16} strokeWidth={1.75} className="text-accent" /> Premium
                {viewer.premiumUntil && (
                  <span className="font-normal text-muted">
                    until {new Date(viewer.premiumUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                )}
              </span>
            ) : (
              <Link href="/subscribe" className="btn btn-ghost">
                <Crown size={16} strokeWidth={1.75} className="text-accent" /> See Premium plans
              </Link>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Avatar name="Guest" src={null} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm text-muted">My Space</p>
              <h1 className="font-display text-[clamp(1.75rem,4.5vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em]">You&apos;re not signed in</h1>
              <p className="mt-1 text-[15px] text-muted">Sign in to keep your place and library on every device.</p>
            </div>
            <Link href="/login?next=%2Fmy-profile" className="btn btn-primary">
              Sign in
            </Link>
          </div>
        )}
      </section>

      {/* continue watching */}
      <section className="mt-8">
        <h2 className="font-display mb-3 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold">Continue watching</h2>
        {rows === null ? (
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-hidden px-4 md:mx-0 md:px-0">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton h-[7.25rem] w-[19rem] shrink-0 !rounded-[var(--r-lg)]" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="glass">
            <EmptyState
              compact
              title="Nothing in progress"
              sub="Start an episode and it waits here, at the second you stopped."
              cta={{ href: "/popular", label: "Find something to play" }}
            />
          </div>
        ) : (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            {rows.map(({ entry, r }) => (
              <ContinueCard key={entry.showSlug} entry={entry} r={r} />
            ))}
          </div>
        )}
      </section>

      {/* tabs */}
      <section className="mt-9">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div key={tab} className="fade-up pt-5">
          {tab === "library" && <LibraryView />}

          {tab === "history" &&
            (rows === null ? (
              <div className="glass p-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="skeleton my-1 h-[72px]" />
                ))}
              </div>
            ) : rows.length > 0 ? (
              <div className="glass p-2">
                {rows.map(({ entry, r }) => (
                  <HistoryRow key={entry.showSlug} entry={entry} r={r} />
                ))}
              </div>
            ) : (
              <div className="glass">
                <EmptyState title="No history yet" sub="Episodes you play will be listed here, newest first." cta={{ href: "/popular", label: "Start listening" }} />
              </div>
            ))}

          {tab === "downloads" && (
            <div className="glass">
              <EmptyState title="Downloads aren't available yet" sub="Offline listening hasn't been built. When it is, your downloaded episodes will live here." />
            </div>
          )}

          {tab === "settings" && (
            <div className="glass divide-y divide-[var(--border)] overflow-hidden">
              <SettingRow title="Language" sub="Your preferred language, kept on this device.">
                <select
                  value={prefs.language}
                  onChange={(e) => updatePrefs({ language: e.target.value })}
                  aria-label="Language"
                  className="glass-input min-h-11 !rounded-full px-4 text-[15px] font-medium"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l} className="bg-[var(--bg-solid)] text-[var(--fg)]">
                      {l}
                    </option>
                  ))}
                </select>
              </SettingRow>

              <SettingRow title="Auto-play next episode" sub="Keep the story going without tapping.">
                <Toggle checked={prefs.autoplay} onChange={(v) => updatePrefs({ autoplay: v })} label="Auto-play next episode" />
              </SettingRow>

              <SettingRow title="Default speed" sub="Applied when the player opens.">
                <div className="flex flex-wrap gap-2">
                  {SPEEDS.map((s) => (
                    <button key={s} type="button" data-active={prefs.speed === s} onClick={() => updatePrefs({ speed: s })} className="chip !min-h-11 tabular-nums">
                      {s}x
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SettingRow title="Parental lock" sub={locked ? "On. A 4-digit PIN is needed to turn it off." : "Protect this profile with a 4-digit PIN."}>
                <span className="flex items-center gap-3">
                  <ShieldCheck size={20} strokeWidth={1.75} className={locked ? "text-accent" : "text-muted"} aria-hidden />
                  <Toggle checked={locked} onChange={onLockToggle} label="Parental lock" />
                </span>
              </SettingRow>

              {viewer && (
                <div className="px-4 py-3.5 sm:px-5">
                  <button type="button" onClick={doSignOut} className="btn btn-ghost w-full sm:w-auto">
                    <LogOut size={17} strokeWidth={1.75} /> Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <ParentalLock open={pinMode !== null} mode={pinMode ?? "setup"} onClose={() => setPinMode(null)} onSuccess={onPinSuccess} />
      {toast.node}
    </div>
  );
}
