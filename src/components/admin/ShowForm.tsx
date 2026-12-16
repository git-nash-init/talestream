"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, ExternalLink, ImagePlus, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { slugify } from "@/lib/filenames";
import { createShowAction, deleteShowAction, setCoverAction, updateShowAction } from "@/app/admin/actions";
import { useConfirm, useToast } from "./AdminProviders";
import MediaPicker from "./MediaPicker";
import Switch from "./Switch";
import {
  ADMIN_LANGUAGES,
  LIMITS,
  SHOW_KINDS,
  type AdminShowDetail,
  type ShowFormValues,
  type ShowKindValue,
} from "./types";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const autoSlug = (title: string) => slugify(title, 80);

function initialValues(show?: AdminShowDetail): ShowFormValues {
  return {
    title: show?.title ?? "",
    slug: show?.slug ?? "",
    description: show?.description ?? "",
    kind: show?.kind ?? "original",
    language: show?.language ?? "Hindi",
    isFree: show?.isFree ?? true,
    isNew: show?.isNew ?? false,
    genres: show?.genres ?? [],
    heroFocusX: show?.heroFocusX ?? 75,
    heroFocusY: show?.heroFocusY ?? 40,
    heroFit: show?.heroFit ?? "contain",
    heroZoom: show?.heroZoom ?? 100,
  };
}

/**
 * Pick the focal point of the home banner. Top: the whole cover with a dot you click or drag.
 * Below: a banner-shaped preview of what the home page will show with that point.
 */
function FocusPicker({
  url,
  x,
  y,
  fit,
  zoom,
  onChange,
}: {
  url: string;
  x: number;
  y: number;
  fit: "contain" | "cover";
  zoom: number;
  onChange: (x: number, y: number) => void;
}) {
  const set = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onChange(
      Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))),
      Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))),
    );
  };
  return (
    <div className="space-y-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Banner focal point"
        aria-valuetext={`${x}% across, ${y}% down`}
        className="relative mx-auto w-40 cursor-crosshair touch-none select-none overflow-hidden rounded-[var(--r-md)] border border-border lg:w-full"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) set(e);
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 2;
          if (e.key === "ArrowLeft") onChange(Math.max(0, x - step), y);
          else if (e.key === "ArrowRight") onChange(Math.min(100, x + step), y);
          else if (e.key === "ArrowUp") onChange(x, Math.max(0, y - step));
          else if (e.key === "ArrowDown") onChange(x, Math.min(100, y + step));
          else return;
          e.preventDefault();
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" draggable={false} className="block h-auto w-full" />
        <span
          aria-hidden
          className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent/70 shadow-[0_0_0_2px_rgb(0_0_0/0.45)]"
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      </div>
      <p className="adm-hint">Preview on the home page:</p>
      <div className="relative aspect-[16/7] w-full overflow-hidden rounded-[var(--r-md)] border border-border bg-black">
        {fit === "contain" ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt=""
              draggable={false}
              className="absolute top-1/2 aspect-[2/3] -translate-y-1/2 rounded-md object-cover shadow-xl"
              style={{ height: `${zoom * 0.86}%`, left: `${x}%`, transform: `translate(-${x}%, -50%)` }}
            />
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: `${x}% ${y}%` }} />
        )}
      </div>
    </div>
  );
}

export default function ShowForm({
  mode,
  show,
  allGenres,
}: {
  mode: "new" | "edit";
  show?: AdminShowDetail;
  allGenres: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [pending, start] = useTransition();

  const base = initialValues(show);
  const [v, setV] = useState<ShowFormValues>(base);
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [extraGenres, setExtraGenres] = useState<string[]>([]);
  const [newGenre, setNewGenre] = useState("");
  const [publish, setPublish] = useState(false);
  const [cover, setCover] = useState<{ id: number | null; url: string | null }>({
    id: show?.coverMediaId ?? null,
    url: show?.coverUrl ?? null,
  });
  const [seenCover, setSeenCover] = useState(show?.coverUrl ?? null);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ title?: string; slug?: string; description?: string }>({});
  const baseKey = JSON.stringify(base);
  const [seenKey, setSeenKey] = useState(baseKey);

  // follow the server copy after a save / refresh (only when the form fields themselves changed on the server)
  if (baseKey !== seenKey) {
    setSeenKey(baseKey);
    if (show) setV(base);
  }
  if ((show?.coverUrl ?? null) !== seenCover) {
    setSeenCover(show?.coverUrl ?? null);
    setCover({ id: show?.coverMediaId ?? null, url: show?.coverUrl ?? null });
  }

  const set = <K extends keyof ShowFormValues>(k: K, val: ShowFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  const onTitle = (t: string) =>
    setV((s) => ({ ...s, title: t, slug: slugTouched ? s.slug : autoSlug(t) }));

  const allNames = [...allGenres, ...extraGenres.filter((g) => !allGenres.some((x) => x.toLowerCase() === g.toLowerCase()))];
  const hasGenre = (g: string) => v.genres.some((x) => x.toLowerCase() === g.toLowerCase());
  const toggleGenre = (g: string) =>
    setV((s) => {
      const on = s.genres.some((x) => x.toLowerCase() === g.toLowerCase());
      if (on) return { ...s, genres: s.genres.filter((x) => x.toLowerCase() !== g.toLowerCase()) };
      if (s.genres.length >= LIMITS.maxGenresPerShow) {
        toast.error(`Pick at most ${LIMITS.maxGenresPerShow} genres.`);
        return s;
      }
      return { ...s, genres: [...s.genres, g] };
    });
  const addGenre = () => {
    const g = newGenre.replace(/\s+/g, " ").trim();
    if (!g) return;
    if (g.length > LIMITS.genre) {
      toast.error(`Genre names can be at most ${LIMITS.genre} characters.`);
      return;
    }
    const existing = allNames.find((x) => x.toLowerCase() === g.toLowerCase());
    if (!existing) setExtraGenres((x) => [...x, g]);
    if (!hasGenre(existing ?? g)) toggleGenre(existing ?? g);
    setNewGenre("");
  };

  const dirty =
    mode === "new" ||
    JSON.stringify({ ...v, genres: [...v.genres].sort() }) !== JSON.stringify({ ...base, genres: [...base.genres].sort() });

  const validate = (): boolean => {
    const f: typeof fieldErr = {};
    if (!v.title.trim()) f.title = "Give the show a title.";
    else if (v.title.trim().length > LIMITS.title) f.title = `Titles can be at most ${LIMITS.title} characters.`;
    const s = v.slug.trim();
    if (s && (!SLUG_RE.test(s) || s.length > LIMITS.slug)) f.slug = "Use only lowercase English letters, numbers and dashes.";
    if (v.description.length > LIMITS.description) f.description = `Keep the description under ${LIMITS.description} characters.`;
    setFieldErr(f);
    return Object.keys(f).length === 0;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validate()) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    start(async () => {
      try {
        if (mode === "new") {
          const res = await createShowAction({ ...v, coverMediaId: cover.id, publish });
          if (res.ok && res.data) {
            toast.success(res.message ?? "Show created.");
            router.push(`/admin/shows/${res.data.id}`);
          } else if (!res.ok) {
            setError(res.error);
            toast.error(res.error);
          }
        } else if (show) {
          const res = await updateShowAction(show.id, v);
          if (res.ok) toast.success(res.message ?? "Saved.");
          else {
            setError(res.error);
            toast.error(res.error);
          }
        }
      } catch {
        const m = "Could not reach the server. Check your connection and try again.";
        setError(m);
        toast.error(m);
      }
    });
  };

  const pickCover = async (m: { id: number }) => {
    if (mode === "new") {
      setCover({ id: m.id, url: `/api/media/${m.id}` });
      setPicker(false);
      toast.success("Cover added. It is saved when you create the show.");
      return;
    }
    if (!show) return;
    const res = await setCoverAction(show.id, m.id);
    if (res.ok) {
      setCover({ id: m.id, url: `/api/media/${m.id}` });
      setPicker(false);
      toast.success(res.message ?? "Cover updated.");
    } else toast.error(res.error);
  };

  const removeCover = async () => {
    if (mode === "new") {
      setCover({ id: null, url: null });
      return;
    }
    if (!show) return;
    const res = await setCoverAction(show.id, null);
    if (res.ok) {
      setCover({ id: null, url: null });
      toast.success(res.message ?? "Cover removed.");
    } else toast.error(res.error);
  };

  const remove = async () => {
    if (!show) return;
    const ok = await confirm({
      title: `Delete "${show.title}"?`,
      body: "The show and all its episodes disappear from the site for good. Your uploaded files stay in the Media library.",
      confirmLabel: "Delete show",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const res = await deleteShowAction(show.id);
      if (res.ok) {
        toast.success(res.message ?? "Show deleted.");
        router.push("/admin/shows");
      } else toast.error(res.error);
    });
  };

  const inputCls = "glass-input adm-input";

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="glass space-y-6 p-5 md:p-7">
          <div>
            <label htmlFor="sf-title" className="adm-label">
              Title
            </label>
            <input
              id="sf-title"
              className={inputCls}
              value={v.title}
              maxLength={LIMITS.title}
              onChange={(e) => onTitle(e.target.value)}
              aria-invalid={!!fieldErr.title}
              aria-describedby={fieldErr.title ? "sf-title-err" : undefined}
              autoComplete="off"
              placeholder="e.g. Monsoon Letters"
              required
            />
            {fieldErr.title && (
              <p id="sf-title-err" className="adm-error">
                {fieldErr.title}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="sf-slug" className="adm-label">
              Web address
            </label>
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden shrink-0 text-sm text-muted sm:inline">/show/</span>
              <input
                id="sf-slug"
                className={inputCls}
                value={v.slug}
                maxLength={LIMITS.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
                aria-invalid={!!fieldErr.slug}
                aria-describedby="sf-slug-hint"
                autoComplete="off"
                spellCheck={false}
                inputMode="url"
                placeholder="made-from-the-title"
              />
            </div>
            {fieldErr.slug ? (
              <p className="adm-error">{fieldErr.slug}</p>
            ) : (
              <p id="sf-slug-hint" className="adm-hint">
                {mode === "edit"
                  ? "Changing this changes the show's link. Old links will stop working."
                  : "Filled in from the title. If the title is not in English letters, we pick a short address for you."}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="sf-desc" className="adm-label">
              Description
            </label>
            <textarea
              id="sf-desc"
              className={inputCls}
              value={v.description}
              maxLength={LIMITS.description}
              onChange={(e) => set("description", e.target.value)}
              aria-invalid={!!fieldErr.description}
              placeholder="A sentence or two about what this show is."
            />
            <div className="mt-1 flex justify-between gap-3">
              {fieldErr.description ? <p className="adm-error">{fieldErr.description}</p> : <span />}
              <span className="adm-hint tabular-nums">
                {v.description.length}/{LIMITS.description}
              </span>
            </div>
          </div>

          <fieldset>
            <legend className="adm-label">What kind of show is it?</legend>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              {SHOW_KINDS.map((k) => (
                <label
                  key={k.value}
                  className="relative flex min-h-[64px] cursor-pointer flex-col justify-center rounded-[var(--r-md)] border border-border bg-surface px-4 py-2.5 transition-colors has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k.value}
                    checked={v.kind === k.value}
                    onChange={() => set("kind", k.value as ShowKindValue)}
                    className="sr-only"
                  />
                  <span className="font-semibold">{k.label}</span>
                  <span className="text-[0.8125rem] text-muted">{k.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="sf-lang" className="adm-label">
                Language
              </label>
              <select id="sf-lang" className={inputCls} value={v.language} onChange={(e) => set("language", e.target.value)}>
                {ADMIN_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="adm-label" id="sf-access-label">
                New episodes start as
              </span>
              <div className="adm-seg" role="group" aria-labelledby="sf-access-label">
                <button type="button" aria-pressed={v.isFree} onClick={() => set("isFree", true)}>
                  Free
                </button>
                <button type="button" aria-pressed={!v.isFree} onClick={() => set("isFree", false)}>
                  Paid
                </button>
              </div>
              <p className="adm-hint">You can change each episode later.</p>
            </div>
          </div>

          <fieldset>
            <legend className="adm-label">Genres</legend>
            {allNames.length === 0 && <p className="adm-hint mb-2">No genres yet. Add the first one below.</p>}
            <div className="flex flex-wrap gap-2">
              {allNames.map((g) => (
                <button key={g} type="button" className="chip" data-active={hasGenre(g)} aria-pressed={hasGenre(g)} onClick={() => toggleGenre(g)}>
                  {g}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                className={inputCls}
                value={newGenre}
                maxLength={LIMITS.genre}
                onChange={(e) => setNewGenre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addGenre();
                  }
                }}
                placeholder="Add another genre"
                aria-label="Add another genre"
              />
              <button type="button" className="btn btn-ghost shrink-0" onClick={addGenre} disabled={!newGenre.trim()}>
                <Plus size={18} aria-hidden /> Add
              </button>
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-x-8 gap-y-1">
            <Switch checked={v.isNew} onChange={(x) => set("isNew", x)} label="Show a “New” tag on this show" onText="Marked as new" offText="Not marked as new" />
            {mode === "new" && (
              <Switch checked={publish} onChange={setPublish} label="Publish right away" onText="Publish right away" offText="Save as draft first" />
            )}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4">
          <div className="glass p-4">
            <h2 className="adm-label">Cover image</h2>
            <div className="mx-auto aspect-[2/3] w-40 overflow-hidden rounded-[var(--r-md)] border border-border bg-surface lg:w-full">
              {cover.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover.url} alt={`Cover for ${v.title || "this show"}`} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-muted">
                  <ImagePlus size={26} aria-hidden />
                  <span>No cover yet. The site shows a colour poster until you add one.</span>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2 lg:justify-start">
              <button type="button" className="btn btn-ghost" onClick={() => setPicker(true)}>
                <ImagePlus size={18} aria-hidden /> {cover.url ? "Change" : "Add cover"}
              </button>
              {cover.url && (
                <button type="button" className="btn btn-ghost" onClick={() => void removeCover()}>
                  Remove
                </button>
              )}
            </div>
            <p className="adm-hint mt-2 text-center lg:text-left">Portrait works best (2:3). JPG, PNG or WebP.</p>
          </div>

          {cover.url && (
            <div className="glass p-4">
              <h2 className="adm-label">Home banner picture</h2>
              <div className="adm-seg mb-3" role="group" aria-label="How the picture fills the home banner">
                <button type="button" aria-pressed={v.heroFit === "contain"} onClick={() => set("heroFit", "contain")}>
                  Whole image
                </button>
                <button type="button" aria-pressed={v.heroFit === "cover"} onClick={() => set("heroFit", "cover")}>
                  Fill banner
                </button>
              </div>
              <p className="adm-hint mb-2">
                {v.heroFit === "contain"
                  ? "The whole cover is shown (nothing is cut off) over a soft blurred copy. Drag the dot to move it left or right, and use Size to make it smaller."
                  : "The cover fills the whole banner and the edges are cropped. Drag the dot to choose the part that must stay in view."}
              </p>
              {v.heroFit === "contain" && (
                <div className="mb-3">
                  <label htmlFor="hero-zoom" className="adm-label flex justify-between">
                    <span>Size</span>
                    <span className="tabular-nums text-muted">{v.heroZoom}%</span>
                  </label>
                  <input
                    id="hero-zoom"
                    type="range"
                    min={50}
                    max={100}
                    step={5}
                    value={v.heroZoom}
                    onChange={(e) => set("heroZoom", Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              )}
              <FocusPicker
                url={cover.url}
                x={v.heroFocusX}
                y={v.heroFocusY}
                fit={v.heroFit}
                zoom={v.heroZoom}
                onChange={(x, y) => setV((s) => ({ ...s, heroFocusX: x, heroFocusY: y }))}
              />
              <button
                type="button"
                className="btn btn-ghost mt-2"
                onClick={() => setV((s) => ({ ...s, heroFocusX: 75, heroFocusY: 40, heroFit: "contain", heroZoom: 100 }))}
              >
                Reset
              </button>
            </div>
          )}

          {mode === "edit" && show && show.status === "published" && (
            <Link href={`/show/${show.slug}`} target="_blank" className="btn btn-ghost w-full">
              <ExternalLink size={18} aria-hidden /> View on the site
            </Link>
          )}
        </aside>

        {/* sticky save bar: always reachable on a phone */}
        <div className="sticky bottom-[5.25rem] z-10 lg:col-span-2 md:bottom-4">
          <div className="glass-strong flex flex-wrap items-center justify-between gap-3 !rounded-[var(--r-md)] px-4 py-3">
            <p role="status" className="flex min-w-0 items-center gap-2 text-sm text-muted">
              {error ? (
                <>
                  <CircleAlert size={16} className="shrink-0 text-accent" aria-hidden />
                  <span className="text-fg">{error}</span>
                </>
              ) : mode === "edit" ? (
                dirty ? "You have unsaved changes." : "All changes saved."
              ) : (
                "Cover and episodes come next, after you create the show."
              )}
            </p>
            <button type="submit" className="btn btn-primary" disabled={pending || !dirty}>
              {pending ? <LoaderCircle size={18} className="adm-spin" aria-hidden /> : <Save size={18} aria-hidden />}
              {mode === "new" ? "Create show" : "Save changes"}
            </button>
          </div>
        </div>
      </form>

      {mode === "edit" && show && (
        <section className="mt-10 border-t border-border pt-6" aria-labelledby="danger-title">
          <h2 id="danger-title" className="font-display text-xl">
            Delete this show
          </h2>
          <p className="mt-1 max-w-[60ch] text-[0.9375rem] text-muted">
            Removes the show and its episodes from the site. Files you uploaded stay in the Media library. If you only want to hide it, switch it to Draft instead.
          </p>
          <button type="button" className="btn btn-ghost mt-3" onClick={() => void remove()} disabled={pending}>
            <Trash2 size={18} aria-hidden /> Delete show
          </button>
        </section>
      )}

      {picker && (
        <MediaPicker
          title="Choose a cover image"
          accept="image"
          as="cover"
          showId={show?.id}
          onClose={() => setPicker(false)}
          onPick={pickCover}
        />
      )}
    </>
  );
}
