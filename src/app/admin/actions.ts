"use server";

/**
 * Admin server actions. Rules every action here follows:
 *  1. starts with requireAdmin() (via run()), because actions are public POST endpoints
 *  2. validates and length-limits input (admin.ts validates again before SQL)
 *  3. writes an audit_log row
 *  4. calls revalidateCatalog(slug) so the public site refreshes, plus revalidatePath so the admin view refreshes
 * Return values are small plain objects: { ok: true, message?, data? } or { ok: false, error }.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createFirstAdmin, hasAnyAdmin, loginAdmin, logoutAdmin } from "@/lib/auth/admin";
import { revalidateCatalog } from "@/lib/db/cache";
import {
  attachMediaToEpisode,
  deleteMedia,
  detachMedia,
  getMedia,
  listMedia,
  MediaError,
  renameMedia,
  setShowCover,
} from "@/lib/db/media";
import { parseEpisodeFilename } from "@/lib/filenames";
import type { AdminDTO } from "@/lib/db/types";
import {
  AdminError,
  clearShowCover,
  createGenre,
  createShow,
  deleteEpisode,
  deleteGenre,
  deleteShow,
  getAdminEpisode,
  getAdminShow,
  getShowSlug,
  listAdminEpisodes,
  mediaUsageSlugs,
  renameGenre,
  setGenreCover,
  setSiteImage,
  reorderEpisodes,
  setEpisodeDuration,
  setShowGenres,
  setSubscriber,
  updateShow,
  upsertEpisode,
  writeAudit,
} from "@/lib/db/admin";
import {
  LIMITS,
  type ActionResult,
  type AdminGenre,
  type AuthFormState,
  type MediaPick,
  type PublishStatus,
  type ShowPayload,
} from "@/components/admin/types";

/* ------------------------------------------------------------------ plumbing */

function failure(e: unknown): { ok: false; error: string } {
  if (e instanceof AdminError) return { ok: false, error: e.message };
  // media.ts throws MediaError with a user-safe message for 4xx cases (not found, name taken, wrong kind, ...)
  if (e instanceof MediaError && e.status < 500) return { ok: false, error: e.message };
  const msg = e instanceof Error ? e.message : "";
  console.error("[admin action]", e);
  if (/Database is not configured/i.test(msg)) {
    return { ok: false, error: "The database is not connected yet. Check the DB_* settings on the server." };
  }
  if (/ECONNREFUSED|ETIMEDOUT|PROTOCOL_CONNECTION_LOST/i.test(msg)) {
    return { ok: false, error: "Could not reach the database. Please try again in a moment." };
  }
  return { ok: false, error: "Something went wrong. Nothing was lost; please try again." };
}

/** requireAdmin() first, always. Errors become friendly { ok:false } results. */
async function run<T = null>(fn: (admin: AdminDTO) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  const admin = await requireAdmin();
  try {
    return await fn(admin);
  } catch (e) {
    return failure(e);
  }
}

/** Refresh the public catalog caches for these shows (or everything) and the admin screens. */
function refresh(slugs: (string | null | undefined)[] = []): void {
  const list = [...new Set(slugs.filter((s): s is string => !!s))];
  if (list.length) for (const s of list) revalidateCatalog(s);
  else revalidateCatalog();
  revalidatePath("/admin", "layout");
}

function toId(v: unknown, what = "item"): number {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new AdminError(`That ${what} was not found.`);
  return n;
}

function cleanFileLabel(name: string): string {
  return name
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ sign in / setup / sign out */

async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || h.get("x-real-ip") || "unknown").slice(0, 64);
}

function safeNext(v: FormDataEntryValue | null): string {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/admin") && !s.startsWith("//") && !s.includes("\\") && !s.startsWith("/admin/login") && !s.startsWith("/admin/setup")
    ? s.slice(0, 300)
    : "/admin";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  if (email.length > LIMITS.email || password.length > 200) return { error: "That email or password is not right." };
  let result: { ok: true } | { ok: false; error: string };
  try {
    result = await loginAdmin(email, password, await clientIp());
  } catch (e) {
    return { error: failure(e).error };
  }
  if (!result.ok) return { error: result.error };
  redirect(safeNext(formData.get("next")));
}

export async function setupAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  try {
    if (await hasAnyAdmin()) redirect("/admin/login");
  } catch (e) {
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
    return { error: failure(e).error };
  }
  const token = String(formData.get("token") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!token || token.length > LIMITS.setupToken) return { error: "Enter the setup code from your server settings." };
  if (!EMAIL_RE.test(email) || email.length > LIMITS.email) return { error: "Enter a valid email address." };
  if (password.length < 10) return { error: "Use at least 10 characters for the password." };
  if (password.length > LIMITS.password) return { error: `The password can be at most ${LIMITS.password} characters.` };
  if (password !== confirm) return { error: "The two passwords do not match." };
  let created: { ok: true } | { ok: false; error: string };
  try {
    created = await createFirstAdmin(token, email, password);
  } catch (e) {
    return { error: failure(e).error };
  }
  if (!created.ok) return { error: created.error };
  await writeAudit(null, "admin.setup", `email:${email}`);
  let ok = false;
  try {
    ok = (await loginAdmin(email, password, await clientIp())).ok;
  } catch {
    ok = false;
  }
  redirect(ok ? "/admin" : "/admin/login");
}

export async function logoutAction(): Promise<void> {
  const admin = await requireAdmin();
  await writeAudit(admin, "admin.logout", `admin:${admin.id}`);
  await logoutAdmin();
  redirect("/admin/login");
}

/* ------------------------------------------------------------------ shows */

export async function createShowAction(p: ShowPayload): Promise<ActionResult<{ id: number; slug: string }>> {
  return run(async (admin) => {
    const { id, slug } = await createShow({
      title: p.title,
      slug: p.slug,
      description: p.description,
      kind: p.kind,
      language: p.language,
      isFree: !!p.isFree,
      isNew: !!p.isNew,
      status: p.publish ? "published" : "draft",
      heroFocusX: p.heroFocusX,
      heroFocusY: p.heroFocusY,
      heroFit: p.heroFit,
      heroZoom: p.heroZoom,
    });
    let note = "";
    try {
      await setShowGenres(id, p.genres ?? []);
    } catch (e) {
      note = ` Genres were not saved: ${failure(e).error}`;
    }
    if (p.coverMediaId) {
      try {
        const m = await getMedia(toId(p.coverMediaId, "image"));
        if (m && m.kind === "image") await setShowCover(id, m.id);
      } catch (e) {
        note += ` The cover was not attached: ${failure(e).error}`;
      }
    }
    await writeAudit(admin, "show.create", `show:${id}`, { slug, title: p.title.slice(0, 100) });
    refresh([slug]);
    return { ok: true, data: { id, slug }, message: `Show created.${note}` };
  });
}

export async function updateShowAction(id: number, p: ShowPayload): Promise<ActionResult<{ slug: string }>> {
  return run(async (admin) => {
    const showId = toId(id, "show");
    const { slug, oldSlug } = await updateShow(showId, {
      title: p.title,
      slug: p.slug,
      description: p.description,
      kind: p.kind,
      language: p.language,
      isFree: !!p.isFree,
      isNew: !!p.isNew,
      heroFocusX: p.heroFocusX,
      heroFocusY: p.heroFocusY,
      heroFit: p.heroFit,
      heroZoom: p.heroZoom,
    });
    await setShowGenres(showId, p.genres ?? []);
    await writeAudit(admin, "show.update", `show:${showId}`, { slug, oldSlug });
    refresh([slug, oldSlug]);
    return { ok: true, data: { slug }, message: "Changes saved." };
  });
}

export async function setShowStatusAction(id: number, status: PublishStatus): Promise<ActionResult> {
  return run(async (admin) => {
    const showId = toId(id, "show");
    const { slug, oldSlug } = await updateShow(showId, { status });
    const eps = status === "published" ? await listAdminEpisodes(showId) : [];
    await writeAudit(admin, status === "published" ? "show.publish" : "show.unpublish", `show:${showId}`, { slug });
    refresh([slug, oldSlug]);
    if (status === "published") {
      const live = eps.filter((e) => e.status === "published").length;
      return { ok: true, message: live ? "Published. It is live on the site." : "Published, but it has no live episodes yet." };
    }
    return { ok: true, message: "Moved to drafts. Viewers can no longer see it." };
  });
}

export async function deleteShowAction(id: number): Promise<ActionResult> {
  return run(async (admin) => {
    const showId = toId(id, "show");
    const gone = await deleteShow(showId);
    await writeAudit(admin, "show.delete", `show:${showId}`, { slug: gone.slug, title: gone.title.slice(0, 100) });
    refresh([gone.slug]);
    return { ok: true, message: `"${gone.title}" was deleted.` };
  });
}

export async function setCoverAction(showId: number, mediaId: number | null): Promise<ActionResult> {
  return run(async (admin) => {
    const sid = toId(showId, "show");
    const slug = await getShowSlug(sid);
    if (!slug) throw new AdminError("That show no longer exists.");
    if (mediaId == null) {
      await clearShowCover(sid);
      await writeAudit(admin, "show.cover.remove", `show:${sid}`);
      refresh([slug]);
      return { ok: true, message: "Cover removed." };
    }
    const m = await getMedia(toId(mediaId, "image"));
    if (!m || m.status === "deleted") throw new AdminError("That image is no longer available.");
    if (m.kind !== "image") throw new AdminError("A cover has to be an image (JPG, PNG or WebP).");
    await setShowCover(sid, m.id);
    await writeAudit(admin, "show.cover.set", `show:${sid}`, { media: m.id });
    refresh([slug]);
    return { ok: true, message: "Cover updated." };
  });
}

/* ------------------------------------------------------------------ episodes */

/** Called once per uploaded file: makes (or fills) an episode using the file name as a hint. */
export async function addEpisodeFromMediaAction(
  showId: number,
  mediaId: number,
): Promise<ActionResult<{ episodeId: number; number: number; title: string }>> {
  return run(async (admin) => {
    const sid = toId(showId, "show");
    const media = await getMedia(toId(mediaId, "file"));
    if (!media || media.status === "deleted") throw new AdminError("That file is no longer available.");
    if (media.kind === "image") throw new AdminError("Episodes need an audio or video file. Use images as the cover.");
    const show = await getAdminShow(sid);
    if (!show) throw new AdminError("That show no longer exists.");
    const eps = await listAdminEpisodes(sid);

    // The upload endpoint already creates (as a draft) or fills the episode when the file name carries a number.
    // Adopt that episode: make it live and give it the show's free/paid default.
    const dup = eps.find((e) => e.mediaId === media.id);
    if (dup) {
      if (dup.status === "draft") await upsertEpisode(sid, { id: dup.id, status: "published", isFree: show.isFree });
      await writeAudit(admin, "episode.add", `episode:${dup.id}`, { show: sid, number: dup.number, media: media.id });
      refresh([show.slug]);
      return {
        ok: true,
        data: { episodeId: dup.id, number: dup.number, title: dup.title },
        message: `File added to episode ${dup.number}: ${dup.title}`,
      };
    }

    let parsed: { number?: number; title: string } | null = null;
    try {
      parsed = parseEpisodeFilename(media.originalName);
    } catch {
      parsed = null;
    }
    const wantedNumber = parsed?.number && Number.isInteger(parsed.number) && parsed.number > 0 ? parsed.number : undefined;
    const title = (parsed?.title || cleanFileLabel(media.originalName)).replace(/\s+/g, " ").trim().slice(0, LIMITS.episodeTitle);

    // 1) a placeholder episode with this number and no file yet: fill it
    const placeholder = wantedNumber ? eps.find((e) => e.number === wantedNumber && !e.mediaId) : undefined;
    let episodeId: number;
    let number: number;
    let finalTitle: string;
    if (placeholder) {
      await attachMediaToEpisode(placeholder.id, media.id);
      const isDefaultTitle = /^episode\s+\d+$/i.test(placeholder.title);
      if (isDefaultTitle && title) await upsertEpisode(sid, { id: placeholder.id, title });
      episodeId = placeholder.id;
      number = placeholder.number;
      finalTitle = isDefaultTitle && title ? title : placeholder.title;
    } else {
      // 2) otherwise make a new episode: use the number from the file name if it is free, else the next one
      const numberFree = wantedNumber && !eps.some((e) => e.number === wantedNumber) ? wantedNumber : undefined;
      let created;
      try {
        created = await upsertEpisode(sid, { number: numberFree, title: title || undefined, durationSec: media.durationSec ?? 0, status: "published" });
      } catch (e) {
        if (numberFree && e instanceof AdminError) {
          created = await upsertEpisode(sid, { title: title || undefined, durationSec: media.durationSec ?? 0, status: "published" });
        } else throw e;
      }
      await attachMediaToEpisode(created.id, media.id);
      episodeId = created.id;
      number = created.number;
      finalTitle = created.title;
    }
    await setEpisodeDuration(episodeId, media.durationSec);
    await writeAudit(admin, "episode.add", `episode:${episodeId}`, { show: sid, number, media: media.id });
    refresh([show.slug]);
    return { ok: true, data: { episodeId, number, title: finalTitle }, message: `Added episode ${number}: ${finalTitle}` };
  });
}

export async function addEmptyEpisodeAction(showId: number, title?: string): Promise<ActionResult<{ episodeId: number }>> {
  return run(async (admin) => {
    const sid = toId(showId, "show");
    const slug = await getShowSlug(sid);
    if (!slug) throw new AdminError("That show no longer exists.");
    const ep = await upsertEpisode(sid, { title: title?.trim() ? title : undefined, status: "draft" });
    await writeAudit(admin, "episode.add", `episode:${ep.id}`, { show: sid, number: ep.number, empty: true });
    refresh([slug]);
    return { ok: true, data: { episodeId: ep.id }, message: `Episode ${ep.number} added. Attach a file to it when you are ready.` };
  });
}

export async function updateEpisodeAction(
  id: number,
  patch: { title?: string; isFree?: boolean; status?: PublishStatus; videoFit?: "fit" | "fill" },
): Promise<ActionResult> {
  return run(async (admin) => {
    const eid = toId(id, "episode");
    const ep = await getAdminEpisode(eid);
    if (!ep) throw new AdminError("That episode no longer exists.");
    const clean: { id: number; title?: string; isFree?: boolean; status?: PublishStatus; videoFit?: "fit" | "fill" } = { id: eid };
    if (patch.videoFit !== undefined) clean.videoFit = patch.videoFit;
    if (patch.title !== undefined) clean.title = patch.title;
    if (patch.isFree !== undefined) clean.isFree = !!patch.isFree;
    if (patch.status !== undefined) clean.status = patch.status;
    await upsertEpisode(ep.showId, clean);
    const what = patch.videoFit !== undefined ? "framing" : patch.title !== undefined ? "rename" : patch.status !== undefined ? patch.status : "access";
    await writeAudit(admin, `episode.${what}`.slice(0, 60), `episode:${eid}`, { show: ep.showId, ...patch, title: patch.title?.slice(0, 100) });
    refresh([ep.showSlug]);
    const message =
      patch.videoFit !== undefined
        ? patch.videoFit === "fill"
          ? "The picture now fills the frame (edges may be cropped)."
          : "The whole picture is shown."
        : patch.title !== undefined
        ? "Title saved."
        : patch.status === "published"
          ? "Episode is live."
          : patch.status === "draft"
            ? "Episode hidden from viewers."
            : patch.isFree
              ? "Episode is now free."
              : "Episode is now for subscribers.";
    return { ok: true, message };
  });
}

export async function attachEpisodeMediaAction(episodeId: number, mediaId: number): Promise<ActionResult> {
  return run(async (admin) => {
    const eid = toId(episodeId, "episode");
    const ep = await getAdminEpisode(eid);
    if (!ep) throw new AdminError("That episode no longer exists.");
    const m = await getMedia(toId(mediaId, "file"));
    if (!m || m.status === "deleted") throw new AdminError("That file is no longer available.");
    if (m.kind === "image") throw new AdminError("Pick an audio or video file for an episode.");
    await attachMediaToEpisode(eid, m.id);
    await setEpisodeDuration(eid, m.durationSec);
    await writeAudit(admin, "episode.attach", `episode:${eid}`, { media: m.id });
    refresh([ep.showSlug]);
    return { ok: true, message: ep.mediaId ? "File replaced." : "File attached." };
  });
}

export async function detachEpisodeMediaAction(episodeId: number): Promise<ActionResult> {
  return run(async (admin) => {
    const eid = toId(episodeId, "episode");
    const ep = await getAdminEpisode(eid);
    if (!ep) throw new AdminError("That episode no longer exists.");
    await detachMedia(eid);
    await writeAudit(admin, "episode.detach", `episode:${eid}`, { media: ep.mediaId });
    refresh([ep.showSlug]);
    return { ok: true, message: "File detached. It is still in your Media library." };
  });
}

export async function deleteEpisodeAction(id: number): Promise<ActionResult> {
  return run(async (admin) => {
    const eid = toId(id, "episode");
    const gone = await deleteEpisode(eid);
    await writeAudit(admin, "episode.delete", `episode:${eid}`, { show: gone.showId, title: gone.title.slice(0, 100) });
    refresh([gone.slug]);
    return { ok: true, message: "Episode deleted. Later episodes were renumbered." };
  });
}

export async function reorderEpisodesAction(showId: number, orderedIds: number[]): Promise<ActionResult> {
  return run(async (admin) => {
    const sid = toId(showId, "show");
    const slug = await getShowSlug(sid);
    if (!slug) throw new AdminError("That show no longer exists.");
    await reorderEpisodes(sid, orderedIds);
    await writeAudit(admin, "episode.reorder", `show:${sid}`, { count: Array.isArray(orderedIds) ? orderedIds.length : 0 });
    refresh([slug]);
    return { ok: true, message: "New order saved." };
  });
}

/* ------------------------------------------------------------------ media library */

function cleanMediaName(v: unknown): string {
  if (typeof v !== "string") throw new AdminError("Type a file name.");
  const s = v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s) throw new AdminError("Type a file name.");
  if (s.length > LIMITS.mediaName) throw new AdminError(`The file name is too long (most ${LIMITS.mediaName} characters).`);
  return s;
}

export async function renameMediaAction(id: number, name: string): Promise<ActionResult<{ storedName: string }>> {
  return run(async (admin) => {
    const mid = toId(id, "file");
    const base = cleanMediaName(name).replace(/\.[a-z0-9]{2,5}$/i, "") || cleanMediaName(name);
    const updated = await renameMedia(mid, base);
    await writeAudit(admin, "media.rename", `media:${mid}`, { to: updated.storedName });
    refresh(await mediaUsageSlugs(mid));
    return { ok: true, data: { storedName: updated.storedName }, message: "File renamed." };
  });
}

export async function deleteMediaAction(id: number): Promise<ActionResult> {
  return run(async (admin) => {
    const mid = toId(id, "file");
    const m = await getMedia(mid);
    if (!m) throw new AdminError("That file no longer exists.");
    const slugs = await mediaUsageSlugs(mid);
    await deleteMedia(mid);
    await writeAudit(admin, "media.delete", `media:${mid}`, { name: m.storedName.slice(0, 100), usedBy: slugs.length });
    refresh(slugs);
    return { ok: true, message: "File deleted." };
  });
}

export async function searchMediaAction(q: string, kind: "audio" | "video" | "image" | "media"): Promise<ActionResult<MediaPick[]>> {
  return run(async () => {
    const query = typeof q === "string" ? q.trim().slice(0, LIMITS.search) : "";
    const k = kind === "audio" || kind === "video" || kind === "image" ? kind : undefined;
    const { items } = await listMedia({ q: query || undefined, kind: k, limit: 40, offset: 0 });
    const picks: MediaPick[] = items
      .filter((m) => m.status === "ready" && (kind !== "media" || m.kind !== "image"))
      .map((m) => ({
        id: m.id,
        kind: m.kind,
        name: m.storedName,
        sizeBytes: m.sizeBytes,
        durationSec: m.durationSec,
        url: `/api/media/${m.id}`,
      }));
    return { ok: true, data: picks };
  });
}

/* ------------------------------------------------------------------ genres */

export async function createGenreAction(name: string): Promise<ActionResult<AdminGenre>> {
  return run(async (admin) => {
    const g = await createGenre(name);
    await writeAudit(admin, "genre.create", `genre:${g.id}`, { name: g.name });
    refresh();
    return { ok: true, data: g, message: `Added "${g.name}".` };
  });
}

export async function renameGenreAction(id: number, name: string): Promise<ActionResult<AdminGenre>> {
  return run(async (admin) => {
    const g = await renameGenre(toId(id, "genre"), name);
    await writeAudit(admin, "genre.rename", `genre:${g.id}`, { name: g.name });
    refresh();
    return { ok: true, data: g, message: "Genre renamed." };
  });
}

export async function setGenreCoverAction(id: number, mediaId: number | null): Promise<ActionResult> {
  return run(async (admin) => {
    const gid = toId(id, "genre");
    const res = await setGenreCover(gid, mediaId == null ? null : toId(mediaId, "image"));
    await writeAudit(admin, mediaId == null ? "genre.cover.remove" : "genre.cover.set", `genre:${gid}`, { name: res.name, media: mediaId });
    refresh();
    return { ok: true, message: mediaId == null ? "Cover removed." : `Cover updated for "${res.name}".` };
  });
}

/* ------------------------------------------------------------------ site images */

export async function setSiteImageAction(slot: string, mediaId: number | null): Promise<ActionResult> {
  return run(async (admin) => {
    await setSiteImage(String(slot), mediaId == null ? null : toId(mediaId, "image"));
    await writeAudit(admin, mediaId == null ? "siteimage.remove" : "siteimage.set", `slot:${String(slot).slice(0, 80)}`, { media: mediaId });
    refresh();
    return { ok: true, message: mediaId == null ? "Back to the generated artwork." : "Banner updated." };
  });
}

export async function deleteGenreAction(id: number): Promise<ActionResult> {
  return run(async (admin) => {
    const gone = await deleteGenre(toId(id, "genre"));
    await writeAudit(admin, "genre.delete", `genre:${id}`, { name: gone.name, shows: gone.showSlugs.length });
    refresh(gone.showSlugs);
    return { ok: true, message: `"${gone.name}" was deleted.` };
  });
}

/* ------------------------------------------------------------------ viewers */

export async function setSubscriberAction(userId: number, on: boolean): Promise<ActionResult> {
  return run(async (admin) => {
    const uid = toId(userId, "viewer");
    const u = await setSubscriber(uid, !!on);
    await writeAudit(admin, on ? "viewer.subscribe" : "viewer.unsubscribe", `user:${uid}`, { name: u.name.slice(0, 80) });
    revalidatePath("/admin", "layout"); // viewers are not part of the public catalog cache
    return { ok: true, message: on ? `${u.name} is now a subscriber.` : `${u.name} is no longer a subscriber.` };
  });
}
