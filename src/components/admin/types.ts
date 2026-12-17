/**
 * Shared admin types and constants. Pure (no server imports) so client components,
 * server components, server actions and src/lib/db/admin.ts can all use them.
 */

export type ActionResult<T = null> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string };

export type PublishStatus = "draft" | "published";

export const SHOW_KINDS = [
  { value: "original", label: "Audio series", hint: "A story told over several episodes" },
  { value: "tv", label: "Video series", hint: "Episodes shot as video" },
  { value: "byte", label: "Short video", hint: "Quick clips, under two minutes" },
] as const;
export type ShowKindValue = (typeof SHOW_KINDS)[number]["value"];
/** Audiobooks were taken off the site: an old one shows as hidden until it is given another kind. */
export const kindLabel = (k: string) => SHOW_KINDS.find((x) => x.value === k)?.label ?? (k === "audiobook" ? "Audiobook (hidden)" : k);

export const ADMIN_LANGUAGES = ["Hindi", "English", "Marathi", "Bengali", "Telugu", "Tamil", "Malayalam"] as const;

/** Length limits shared by form inputs (maxLength) and server validation. */
export const LIMITS = {
  title: 200,
  slug: 160,
  description: 4000,
  genre: 60,
  maxGenresPerShow: 12,
  episodeTitle: 200,
  mediaName: 120,
  search: 100,
  email: 255,
  password: 72,
  setupToken: 200,
  maxEpisodesPerShow: 2000,
} as const;

export interface AdminShowRow {
  id: number;
  slug: string;
  title: string;
  kind: ShowKindValue;
  language: string;
  status: PublishStatus;
  isFree: boolean;
  isNew: boolean;
  coverMediaId: number | null;
  coverUrl: string | null;
  episodeCount: number;
  publishedEpisodes: number;
  updatedAt: string; // ISO
}

export interface AdminShowDetail {
  id: number;
  slug: string;
  title: string;
  description: string;
  kind: ShowKindValue;
  language: string;
  status: PublishStatus;
  isFree: boolean;
  isNew: boolean;
  coverMediaId: number | null;
  coverUrl: string | null;
  genres: string[];
  createdAt: string;
  heroFocusX?: number;
  heroFocusY?: number;
  heroFit?: "contain" | "cover";
  heroZoom?: number;
}

export interface AdminEpisode {
  id: number;
  showId: number;
  number: number;
  title: string;
  durationSec: number;
  isFree: boolean;
  status: PublishStatus;
  mediaId: number | null;
  mediaKind: "audio" | "video" | "image" | null;
  mediaName: string | null;
  mediaSize: number | null;
  mediaDurationSec: number | null;
  /** Video pipeline (migration 003). Optional so the panel still works before that migration has run. */
  audioMediaId?: number | null;
  /** status of the episode's VIDEO file */
  processing?: ProcessingStatus;
  processingError?: string | null;
  /** how the player frames the picture: whole picture ("fit") or cropped to fill ("fill") */
  videoFit?: "fit" | "fill";
}

/** Where a video is in the preparation pipeline (media_files.processing_status). */
export type ProcessingStatus = "none" | "queued" | "processing" | "ready" | "failed";

/** How often the admin pages re-check videos that are queued or processing. */
export const POLL_MS = 5000;

export const PREPARE_EXPLAINER =
  "We prepare long videos so they stream in small pieces, and make a small audio-only copy.";

export const isBusy =(s: ProcessingStatus | null | undefined): boolean => s === "queued" || s === "processing";

/** One item of GET /api/admin/media/status?ids=... */
export interface MediaStatusItem {
  id: number;
  processingStatus: ProcessingStatus;
  processingError: string | null;
  audioMediaId: number | null;
  durationSec: number | null;
}

export interface AdminGenre {
  id: number;
  name: string;
  slug: string;
  count: number;
  /** uploaded cover image (media id / url), or null = generated artwork */
  coverMediaId: number | null;
  coverUrl: string | null;
}

export interface AdminViewer {
  id: number;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  isSubscriber: boolean;
  /** ISO end of the paid time while it is running, else null. */
  premiumUntil: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminStats {
  shows: number;
  publishedShows: number;
  episodes: number;
  mediaCount: number;
  viewers: number;
  subscribers: number;
  storageBytes: number;
  storageByKind: { audio: number; video: number; image: number };
  /** audio-only copies made from videos (already included in storageBytes) */
  derivedAudioBytes: number;
  /** video pipeline counts; all zero before migration 003 */
  processing: { queued: number; processing: number; failed: number };
}

/** Trimmed media row used by the picker (keeps the payload small). */
export interface MediaPick {
  id: number;
  kind: "audio" | "video" | "image";
  name: string;
  sizeBytes: number;
  durationSec: number | null;
  url: string;
}

export interface ShowFormValues {
  title: string;
  slug: string;
  description: string;
  kind: ShowKindValue;
  language: string;
  isFree: boolean;
  isNew: boolean;
  genres: string[];
  /** where the home-page hero image is anchored, 0-100 (%) */
  heroFocusX: number;
  heroFocusY: number;
  /** "contain": whole poster visible (default); "cover": fill the banner and crop */
  heroFit: "contain" | "cover";
  /** poster size in "contain" mode, 50-100 (% of the banner height) */
  heroZoom: number;
}

/** Payload for create/update show actions. */
export interface ShowPayload extends ShowFormValues {
  coverMediaId?: number | null;
  publish?: boolean;
}

/** useActionState result for the login and setup forms. */
export type AuthFormState = { error: string } | null;
