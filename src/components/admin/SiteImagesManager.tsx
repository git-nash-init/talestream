"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ImageOff, ImagePlus, LoaderCircle } from "lucide-react";
import { setSiteImageAction } from "@/app/admin/actions";
import { SITE_IMAGE_SLOTS, type SiteImageSlot } from "@/lib/siteImages";
import { bundledImage } from "@/lib/imageDefaults";
import { useToast } from "./AdminProviders";
import MediaPicker from "./MediaPicker";

type Images = Record<string, { mediaId: number; url: string }>;

/** One card per image spot. Empty spots show the generated artwork on the site. */
export default function SiteImagesManager({ images }: { images: Images }) {
  const groups = [...new Set(SITE_IMAGE_SLOTS.map((s) => s.group))];
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g} aria-labelledby={`grp-${g}`}>
          <h2 id={`grp-${g}`} className="font-display mb-3 text-xl">
            {g}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {SITE_IMAGE_SLOTS.filter((s) => s.group === g).map((s) => (
              <SlotCard key={s.slot} slot={s} current={images[s.slot] ?? null} />
            ))}
          </ul>
        </section>
      ))}

      <section className="glass p-4 md:p-5">
        <h2 className="font-display text-xl">Other pictures</h2>
        <ul className="mt-2 space-y-1 text-[0.9375rem] text-muted">
          <li>
            <strong className="text-fg">Show covers</strong> and the home banner position: open a show in <Link href="/admin/shows" className="font-semibold text-accent hover:underline">Shows</Link>.
          </li>
          <li>
            <strong className="text-fg">Genre pictures</strong>: <Link href="/admin/genres" className="font-semibold text-accent hover:underline">Genres</Link>.
          </li>
          <li>
            <strong className="text-fg">All uploaded files</strong>, rename or delete: <Link href="/admin/media" className="font-semibold text-accent hover:underline">Media</Link>.
          </li>
        </ul>
      </section>
    </div>
  );
}

function SlotCard({ slot, current }: { slot: SiteImageSlot; current: { mediaId: number; url: string } | null }) {
  const fallback = bundledImage(slot.slot); // the default image that ships with the site, if any
  const shown = current?.url ?? fallback;
  const toast = useToast();
  const [picker, setPicker] = useState(false);
  const [pending, start] = useTransition();

  const pick = async (m: { id: number }) => {
    const res = await setSiteImageAction(slot.slot, m.id);
    if (res.ok) {
      toast.success(res.message ?? "Saved.");
      setPicker(false);
    } else toast.error(res.error);
  };

  const remove = () =>
    start(async () => {
      const res = await setSiteImageAction(slot.slot, null);
      if (res.ok) toast.success(res.message ?? "Removed.");
      else toast.error(res.error);
    });

  return (
    <li className={`glass overflow-hidden ${pending ? "opacity-60" : ""}`}>
      <button
        type="button"
        onClick={() => setPicker(true)}
        aria-label={current ? `Change the banner for ${slot.label}` : `Add a banner for ${slot.label}`}
        className="group relative block aspect-[16/6] w-full overflow-hidden border-b border-border bg-[var(--surface)] text-muted"
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center">
            <span className="flex flex-col items-center gap-1 text-sm">
              <ImagePlus size={22} aria-hidden />
              Generated artwork
            </span>
          </span>
        )}
        <span className="absolute inset-0 grid place-items-center bg-black/0 text-sm font-semibold text-white opacity-0 transition-[opacity,background-color] group-hover:bg-black/45 group-hover:opacity-100 group-focus-visible:bg-black/45 group-focus-visible:opacity-100">
          {current ? "Change image" : "Add image"}
        </span>
      </button>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{slot.label}</p>
          <p className="text-[0.8125rem] text-muted">{current ? "Custom image" : fallback ? "Default image" : "Using generated artwork"}</p>
        </div>
        <button type="button" className="btn btn-ghost !min-h-10 !px-3" onClick={() => setPicker(true)}>
          <ImagePlus size={16} aria-hidden /> {current ? "Change" : "Add"}
        </button>
        {current && (
          <button type="button" className="icon-btn text-muted hover:text-fg" aria-label={`Remove the image for ${slot.label}`} title="Back to generated artwork" onClick={remove} disabled={pending}>
            {pending ? <LoaderCircle size={18} className="adm-spin" aria-hidden /> : <ImageOff size={18} aria-hidden />}
          </button>
        )}
      </div>
      <p className="adm-hint px-3 pb-3">{slot.hint}</p>
      {picker && <MediaPicker title={`Banner for ${slot.label}`} accept="image" onClose={() => setPicker(false)} onPick={pick} />}
    </li>
  );
}
