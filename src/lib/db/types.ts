import type { Show } from "../types";

/** A catalog show as returned by DB queries. Superset of the legacy `Show` so existing components keep working. */
export interface ShowDTO extends Show {
  id: number;
  coverUrl: string | null; // e.g. /api/media/12, or null -> generated gradient poster
  status: "draft" | "published";
  createdAt: string; // ISO
  /** 8 s silent preview clip of the show's first video (home carousel), or null */
  previewUrl?: string | null;
  /** video size + real picture area of the preview clip (black bars excluded) */
  previewPicture?: PictureInfo | null;
  /** where the hero image is anchored, 0-100 (%) */
  heroFocusX?: number;
  heroFocusY?: number;
  /** "contain": whole poster visible; "cover": fill the banner (crop) */
  heroFit?: "contain" | "cover";
  /** poster size in "contain" mode, 50-100 (% of banner height) */
  heroZoom?: number;
}

/** Size of a video and the real picture inside it (black bars excluded). */
export interface PictureInfo {
  w: number;
  h: number;
  x: number;
  y: number;
  cw: number;
  ch: number;
}

export interface EpisodeDTO {
  /** "fit" = whole picture visible, "fill" = crop to fill the frame */
  videoFit: "fit" | "fill";
  picture: PictureInfo | null;
  id: number;
  showId: number;
  number: number;
  title: string;
  durationSec: number;
  isFree: boolean;
  mediaId: number | null;
  mediaKind: "audio" | "video" | null;
  status: "draft" | "published";
  /**
   * Audio-only file for audio mode. For a video episode: the derived .m4a (null until processed).
   * For an audio episode: the same id as `mediaId`.
   */
  audioMediaId: number | null;
  /** Processing state of the episode's VIDEO file ("none" for audio episodes / no media). */
  processing: ProcessingStatus;
  processingError: string | null;
}

export type ProcessingStatus = "none" | "queued" | "processing" | "ready" | "failed";

export interface MediaDTO {
  id: number;
  kind: "audio" | "video" | "image";
  originalName: string;
  storedName: string;
  relPath: string;
  mime: string;
  sizeBytes: number;
  durationSec: number | null;
  status: "uploading" | "ready" | "deleted";
  createdAt: string;
  /** Video pipeline state (videos only; "none" for audio/image). */
  processingStatus: ProcessingStatus;
  processingError: string | null;
  /** Set on a derived audio-only track: the id of the video it was extracted from. */
  derivedFromId: number | null;
  /** For a video: its derived audio-only track (ready), else null. Filled by the media library. */
  audioMediaId?: number | null;
  /** filled by the media library: where this file is attached */
  usedBy?: { type: "episode" | "cover"; showId: number; showTitle: string; episodeNumber?: number }[];
}

export interface ViewerDTO {
  id: number;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  isSubscriber: boolean;
  /** ISO end of the paid time while it is running; null for free viewers and for access without an end date. */
  premiumUntil: string | null;
}

export interface AdminDTO {
  id: number;
  email: string;
  role: "owner" | "editor";
}

export interface ShowFilter {
  kind?: Show["kind"];
  genre?: string;
  language?: string;
  q?: string;
  sort?: "popular" | "new" | "rating";
  limit?: number;
  offset?: number;
  includeDrafts?: boolean; // admin only
}
