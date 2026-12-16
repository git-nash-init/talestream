import type { PlayEpisode } from "./types";

export type PlayerMode = "audio" | "video";

/**
 * What is actually playing right now.
 *  - sim:   no file yet (timer-driven stand-in)
 *  - audio: an episode whose own file is audio (`<audio>`)
 *  - video: the video file (`<video>`)
 */
export type Channel = "sim" | "audio" | "video";

export interface Resolved {
  /** the single URL this episode may request; undefined = simulated */
  src?: string;
  /** which element plays it */
  element: "audio" | "video";
  channel: Channel;
}

export const mediaUrl = (id: number) => `/api/media/${id}`;

/** The stage an episode gets: the picture, unless its own file is audio and there is nothing to see. */
export const modeOf = (ep: Pick<PlayEpisode, "mediaKind">): PlayerMode => (ep.mediaKind === "audio" ? "audio" : "video");

/** An episode always plays its own file. A locked or file-less episode resolves to the simulated engine. */
export function resolvePlayback(ep: PlayEpisode, locked: boolean): Resolved {
  const kind = modeOf(ep);
  if (!ep.mediaId || locked) return { element: kind, channel: "sim" };
  return { src: mediaUrl(ep.mediaId), element: kind, channel: kind };
}
