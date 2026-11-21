import type { Episode, Show, ShowKind } from "./types";

export const GENRES = [
  "Drama", "Romance", "Crime", "Thriller", "Horror", "Comedy", "Fantasy", "Family Drama",
  "Business", "Career", "Health", "Lifestyle", "Historical", "Motivation", "Science", "Feel Good",
];
export const LANGUAGES = ["Hindi", "English", "Marathi", "Bengali", "Telugu", "Tamil", "Malayalam"] as const;
export const MOST_SEARCHED = [
  "Family & Drama", "Betrayal", "Power & Ambition", "Hidden Identity", "Forbidden Love",
  "Romance", "Underdog", "Supernatural", "Billionaire", "Detective",
];

// Original, made-up titles. Posters are generated gradients, no third-party artwork.
const SEED: [string, ShowKind, string[], string][] = [
  ["The Midnight Ledger", "original", ["Crime", "Thriller"], "An accountant finds a second set of books that names half the city."],
  ["Monsoon Letters", "original", ["Romance", "Drama"], "Two strangers swap letters through one long rainy season."],
  ["Inspector Vikram: Cold Trail", "original", ["Crime", "Thriller"], "A decade-old case reopens with one new witness."],
  ["The Last Tenant", "original", ["Horror"], "Flat 4B has never kept a tenant past the first full moon."],
  ["Crown of Ash", "original", ["Fantasy", "Drama"], "A forgotten heir returns to a kingdom that burned her name."],
  ["Chai & Chaos", "original", ["Comedy", "Family Drama"], "Three generations, one kitchen, zero privacy."],
  ["Startup Sutra", "audiobook", ["Business", "Career"], "Lessons from founders who failed before they scaled."],
  ["Think Like a Strategist", "audiobook", ["Business", "Motivation"], "A practical guide to decisions under pressure."],
  ["Money Made Simple", "audiobook", ["Business", "Lifestyle"], "Budgeting, investing and saving explained without jargon."],
  ["The Discipline Habit", "audiobook", ["Motivation", "Health"], "Small routines that compound into a changed life."],
  ["Mind Over Marathon", "audiobook", ["Health", "Motivation"], "Training your head before your legs."],
  ["Echoes of the Empire", "audiobook", ["Historical"], "Seven turning points that shaped the subcontinent."],
  ["How Science Works", "audiobook", ["Science"], "From curiosity to discovery, in plain language."],
  ["The Quiet Billionaire", "original", ["Drama", "Romance"], "He hides his wealth. She hides her past."],
  ["Second Chance Café", "original", ["Romance", "Feel Good"], "A tiny café reunites two old friends."],
  ["Shadow Syndicate", "original", ["Crime", "Thriller"], "Inside a gang that runs on loyalty and lies."],
  ["The Ninth Door", "original", ["Horror", "Thriller"], "Every door in the house leads somewhere it should not."],
  ["Palace of Whispers", "original", ["Historical", "Drama"], "Court secrets told by the servants who heard everything."],
  ["Tara's Revenge", "original", ["Drama", "Thriller"], "She waited ten years to settle one score."],
  ["Family First", "original", ["Family Drama"], "A will, a feud and a wedding on the same weekend."],
  ["Detective Mira: Blackout", "original", ["Crime"], "The whole city loses power. One crime gets solved in the dark."],
  ["Heartbeat Hotel", "tv", ["Romance", "Drama"], "Short episodes, long feelings, one lobby."],
  ["Boss Bahu", "tv", ["Family Drama", "Comedy"], "The new daughter-in-law runs the company and the house."],
  ["Vendetta in Velvet", "tv", ["Thriller", "Romance"], "A masked ball turns into a manhunt."],
  ["Runaway Groom", "tv", ["Comedy", "Romance"], "He fled the wedding. She followed him to the airport."],
  ["Night Shift Stories", "tv", ["Horror"], "Ten-minute chills from a 24-hour diner."],
  ["Millionaire's Maid", "tv", ["Drama"], "She cleans the house. She also owns the deed."],
  ["Byte-Size Business", "byte", ["Business"], "One idea. Sixty seconds."],
  ["Quick Calm", "byte", ["Health"], "A minute of breathing, anywhere."],
  ["Fact Check India", "byte", ["Information" as string], "Viral claims, tested fast."],
];

const LANG_CYCLE = ["Hindi", "Hindi", "English", "Hindi", "Marathi", "Hindi", "Bengali", "Telugu", "Tamil", "Hindi", "Malayalam"] as const;

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function rand(seed: number) {
  // deterministic pseudo-random in [0,1)
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export const SHOWS: Show[] = SEED.map(([title, kind, genres, description], i) => ({
  slug: slugify(title),
  title,
  description,
  kind,
  genres,
  language: LANG_CYCLE[i % LANG_CYCLE.length],
  episodes: kind === "byte" ? 40 : kind === "tv" ? 30 + Math.floor(rand(i) * 40) : 12 + Math.floor(rand(i + 3) * 28),
  plays: Math.floor(500 + rand(i + 7) * 900_000),
  rating: Math.round((3.8 + rand(i + 11) * 1.2) * 10) / 10,
  isNew: i % 4 === 0,
  isFree: i % 3 !== 0,
  hue: Math.floor((i * 47 + rand(i) * 40) % 360),
  episodeMinutes: kind === "byte" ? 1 : kind === "tv" ? 2 : 6 + Math.floor(rand(i + 5) * 12),
}));

export const getShow = (slug: string) => SHOWS.find((s) => s.slug === slug);
export const byKind = (k: ShowKind) => SHOWS.filter((s) => s.kind === k);
export const byGenre = (g: string) => SHOWS.filter((s) => s.genres.some((x) => x.toLowerCase() === g.toLowerCase()));
export const topShows = (n = 10) => [...SHOWS].sort((a, b) => b.plays - a.plays).slice(0, n);
export const newShows = () => SHOWS.filter((s) => s.isNew);
export const similar = (s: Show, n = 8) =>
  SHOWS.filter((x) => x.slug !== s.slug && x.genres.some((g) => s.genres.includes(g))).slice(0, n);

export function search(q: string) {
  const t = q.trim().toLowerCase();
  if (!t) return [];
  return SHOWS.filter(
    (s) =>
      s.title.toLowerCase().includes(t) ||
      s.description.toLowerCase().includes(t) ||
      s.genres.some((g) => g.toLowerCase().includes(t)),
  );
}

export function episodesFor(show: Show): Episode[] {
  return Array.from({ length: show.episodes }, (_, i) => ({
    showSlug: show.slug,
    number: i + 1,
    title: `Episode ${i + 1}`,
    durationSec: show.episodeMinutes * 60 + Math.floor(rand(show.hue + i) * 90),
    isFree: show.isFree || i < 3,
  }));
}

export function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
export function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
