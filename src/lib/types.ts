export type ShowKind = "audiobook" | "original" | "tv" | "byte";

export interface Show {
  slug: string;
  title: string;
  description: string;
  kind: ShowKind;
  genres: string[];
  language: "Hindi" | "English" | "Marathi" | "Bengali" | "Telugu" | "Tamil" | "Malayalam";
  episodes: number;
  plays: number;
  rating: number; // 0-5
  isNew: boolean;
  isFree: boolean;
  /** 0-359, drives the generated poster gradient (no copyrighted artwork) */
  hue: number;
  /** minutes per episode */
  episodeMinutes: number;
}

export interface Episode {
  showSlug: string;
  number: number;
  title: string;
  durationSec: number;
  isFree: boolean;
}

export interface Profile {
  id: string;
  username: string;
  avatarHue: number;
  isSubscriber: boolean;
  parentalLock: boolean;
}

export interface ProgressEntry {
  showSlug: string;
  episode: number;
  positionSec: number;
  updatedAt: string;
}
