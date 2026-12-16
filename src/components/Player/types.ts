import type { ShowDTO } from "@/lib/db/types";

/** What the player needs to know about a show. Plain JSON: safe to pass from server components. */
export interface PlayShow {
  slug: string;
  title: string;
  hue: number;
  coverUrl: string | null;
  episodes: number;
  kind: ShowDTO["kind"];
}

export type ProcessingState = "none" | "queued" | "processing" | "ready" | "failed";

/**
 * One playable episode. `mediaId` -> /api/media/<id>; null means there is no file yet (simulated playback).
 * `audioMediaId` is the small audio-only rendition of a video file (made by the video pipeline); `processing`
 * is the status of that pipeline for the episode's video file.
 */
export interface PlayEpisode {
  number: number;
  title: string;
  durationSec: number;
  isFree: boolean;
  mediaId: number | null;
  mediaKind: "audio" | "video" | null;
  audioMediaId: number | null;
  processing: ProcessingState;
  processingError: string | null;
  /** "fit": show the whole picture; "fill": crop to fill the frame */
  videoFit: "fit" | "fill";
  /** video size + detected real picture area (black bars excluded); null until measured */
  picture: { w: number; h: number; x: number; y: number; cw: number; ch: number } | null;
}

/** What the server hands over (the pipeline fields may be missing until the catalog exposes them). */
export type PlayEpisodeInput = Omit<PlayEpisode, "audioMediaId" | "processing" | "processingError" | "videoFit" | "picture"> & {
  audioMediaId?: number | null;
  processing?: ProcessingState;
  processingError?: string | null;
  videoFit?: "fit" | "fill";
  picture?: PlayEpisode["picture"];
};

export const toPlayShow = (s: ShowDTO): PlayShow => ({
  slug: s.slug,
  title: s.title,
  hue: s.hue,
  coverUrl: s.coverUrl,
  episodes: s.episodes,
  kind: s.kind,
});

export const toPlayEpisodes = (list: PlayEpisodeInput[]): PlayEpisode[] =>
  list
    .map((e) => ({
      number: e.number,
      title: e.title,
      durationSec: e.durationSec,
      isFree: e.isFree,
      mediaId: e.mediaId ?? null,
      mediaKind: e.mediaKind ?? null,
      audioMediaId: e.audioMediaId ?? null,
      processing: e.processing ?? "none",
      processingError: e.processingError ?? null,
      videoFit: e.videoFit === "fill" ? ("fill" as const) : ("fit" as const),
      picture: e.picture ?? null,
    }))
    .sort((a, b) => a.number - b.number);

/** Locked = paid episode and the viewer is not a subscriber. */
export const isLocked = (e: Pick<PlayEpisode, "isFree">, subscriber: boolean) => !e.isFree && !subscriber;
