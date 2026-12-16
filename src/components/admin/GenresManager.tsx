"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ImageOff, ImagePlus, LoaderCircle, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import { createGenreAction, deleteGenreAction, renameGenreAction, setGenreCoverAction } from "@/app/admin/actions";
import { useConfirm, useToast } from "./AdminProviders";
import MediaPicker from "./MediaPicker";
import { genreTileDefault } from "@/lib/imageDefaults";
import { EmptyState } from "./ui";
import { LIMITS, type AdminGenre } from "./types";

export default function GenresManager({ genres }: { genres: AdminGenre[] }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.replace(/\s+/g, " ").trim();
    if (!n) {
      setErr("Type a genre name first.");
      return;
    }
    setErr(null);
    start(async () => {
      const res = await createGenreAction(n);
      if (res.ok) {
        toast.success(res.message ?? "Genre added.");
        setName("");
      } else {
        setErr(res.error);
        toast.error(res.error);
      }
    });
  };

  return (
    <>
      <form onSubmit={add} className="glass mb-5 p-4 md:p-5" noValidate>
        <label htmlFor="new-genre" className="adm-label">
          Add a genre
        </label>
        <div className="flex gap-2">
          <input
            id="new-genre"
            className="glass-input adm-input"
            value={name}
            maxLength={LIMITS.genre}
            onChange={(e) => {
              setName(e.target.value);
              setErr(null);
            }}
            placeholder="e.g. Mythology"
            aria-invalid={!!err}
            aria-describedby={err ? "new-genre-err" : undefined}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary shrink-0" disabled={pending}>
            {pending ? <LoaderCircle size={18} className="adm-spin" aria-hidden /> : <Plus size={18} aria-hidden />} Add
          </button>
        </div>
        {err && (
          <p id="new-genre-err" className="adm-error" role="alert">
            {err}
          </p>
        )}
      </form>

      <div className="glass overflow-hidden">
        {genres.length === 0 ? (
          <EmptyState icon={<Tags size={22} aria-hidden />} title="No genres yet" body="Genres help viewers browse. Add a few, like Drama, Crime or Business, then tag your shows with them." />
        ) : (
          <ul className="adm-list">
            {genres.map((g) => (
              <GenreRow key={g.id} g={g} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function GenreRow({ g }: { g: AdminGenre }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(g.name);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) ref.current?.select();
  }, [editing]);

  const save = () => {
    const n = draft.replace(/\s+/g, " ").trim();
    if (!n || n === g.name) {
      setEditing(false);
      setDraft(g.name);
      return;
    }
    start(async () => {
      const res = await renameGenreAction(g.id, n);
      if (res.ok) {
        toast.success(res.message ?? "Genre renamed.");
        setEditing(false);
      } else toast.error(res.error);
    });
  };

  const pickCover = async (m: { id: number }) => {
    const res = await setGenreCoverAction(g.id, m.id);
    if (res.ok) {
      toast.success(res.message ?? "Cover updated.");
      setPicker(false);
    } else toast.error(res.error);
  };

  const removeCover = () => {
    start(async () => {
      const res = await setGenreCoverAction(g.id, null);
      if (res.ok) toast.success(res.message ?? "Cover removed.");
      else toast.error(res.error);
    });
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete the genre “${g.name}”?`,
      body: g.count
        ? `It will be removed from ${g.count} ${g.count === 1 ? "show" : "shows"}. The shows themselves are not deleted.`
        : "No show uses it, so nothing else changes.",
      confirmLabel: "Delete genre",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const res = await deleteGenreAction(g.id);
      if (res.ok) toast.success(res.message ?? "Genre deleted.");
      else toast.error(res.error);
    });
  };

  return (
    <li className={`flex items-center gap-2 px-3 py-2 md:px-4 ${pending ? "opacity-60" : ""}`}>
      {editing ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            ref={ref}
            value={draft}
            maxLength={LIMITS.genre}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setDraft(g.name);
              }
            }}
            aria-label={`New name for ${g.name}`}
            className="glass-input adm-input min-w-0"
          />
          <button type="submit" className="icon-btn text-accent" aria-label="Save name" disabled={pending}>
            {pending ? <LoaderCircle size={18} className="adm-spin" aria-hidden /> : <Check size={20} aria-hidden />}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Cancel renaming"
            onClick={() => {
              setEditing(false);
              setDraft(g.name);
            }}
          >
            <X size={20} aria-hidden />
          </button>
        </form>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setPicker(true)}
            aria-label={g.coverUrl ? `Change the cover image for ${g.name}` : `Add a cover image for ${g.name}`}
            title={g.coverUrl ? "Change cover image" : "Add a cover image"}
            className="group relative grid h-12 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[var(--r-sm)] border border-border bg-[var(--surface)] text-muted transition-colors hover:text-fg"
          >
            {g.coverUrl ?? genreTileDefault(g.name) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={(g.coverUrl ?? genreTileDefault(g.name))!} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <ImagePlus size={18} aria-hidden />
            )}
          </button>
          <div className="min-w-0 flex-1 py-1">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="text-[0.8125rem] tabular-nums text-muted">
              {g.count} {g.count === 1 ? "show" : "shows"}
              {!g.coverUrl && (genreTileDefault(g.name) ? " · default image" : " · generated artwork")}
            </p>
          </div>
          {g.coverUrl && (
            <button type="button" className="icon-btn text-muted hover:text-fg" aria-label={`Remove the cover image from ${g.name}`} title="Remove cover image" onClick={removeCover} disabled={pending}>
              <ImageOff size={18} aria-hidden />
            </button>
          )}
          <button
            type="button"
            className="icon-btn text-muted hover:text-fg"
            aria-label={`Rename ${g.name}`}
            onClick={() => {
              setDraft(g.name);
              setEditing(true);
            }}
          >
            <Pencil size={18} aria-hidden />
          </button>
          <button type="button" className="icon-btn text-muted hover:text-accent" aria-label={`Delete ${g.name}`} onClick={() => void remove()} disabled={pending}>
            <Trash2 size={18} aria-hidden />
          </button>
        </>
      )}
      {picker && <MediaPicker title={`Cover image for ${g.name}`} accept="image" onClose={() => setPicker(false)} onPick={pickCover} />}
    </li>
  );
}
