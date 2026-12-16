/**
 * Fixed list of site image slots the admin can change (page banners). Pure data: safe for client and server.
 * A slot with no uploaded image shows the generated artwork, so nothing breaks when a slot is empty.
 */
export interface SiteImageSlot {
  slot: string;
  group: string;
  label: string;
  hint: string;
}

const LANGUAGES = ["Hindi", "English", "Marathi", "Bengali", "Telugu", "Tamil", "Malayalam"] as const;
/** The genres from the seed data (slug, label). A new genre has no banner slot until it is added here. */
const GENRE_BANNERS: [string, string][] = [
  ["drama", "Drama"], ["romance", "Romance"], ["crime", "Crime"], ["thriller", "Thriller"], ["horror", "Horror"],
  ["comedy", "Comedy"], ["fantasy", "Fantasy"], ["family-drama", "Family Drama"], ["business", "Business"],
  ["career", "Career"], ["health", "Health"], ["lifestyle", "Lifestyle"], ["historical", "Historical"],
  ["motivation", "Motivation"], ["science", "Science"], ["feel-good", "Feel Good"], ["information", "Information"],
];
const BANNER_HINT = "Wide banner, about 1600 x 520 px (JPG, PNG or WebP). The title sits on the left, so keep the subject to the right.";

export const SITE_IMAGE_SLOTS: SiteImageSlot[] = [
  { slot: "banner:audiobooks", group: "Main pages", label: "Audiobooks page", hint: BANNER_HINT },
  { slot: "banner:new-hot", group: "Main pages", label: "New & Hot page", hint: BANNER_HINT },
  { slot: "banner:collection:top", group: "Collections", label: "Top charts", hint: BANNER_HINT },
  { slot: "banner:collection:new", group: "Collections", label: "New releases", hint: BANNER_HINT },
  { slot: "banner:collection:free", group: "Collections", label: "Free to listen", hint: BANNER_HINT },
  { slot: "banner:collection:recommended", group: "Collections", label: "Recommended for you", hint: BANNER_HINT },
  ...LANGUAGES.map((l) => ({ slot: `banner:language:${l}`, group: "Language pages", label: `${l} stories`, hint: BANNER_HINT })),
  ...GENRE_BANNERS.map(([slug, label]) => ({
    slot: `banner:genre:${slug}`,
    group: "Genre pages",
    label: `${label} genre page`,
    hint: `${BANNER_HINT} The small tile on the Explore page is set on the Genres page.`,
  })),
];

export const isSiteImageSlot = (slot: unknown): slot is string => typeof slot === "string" && SITE_IMAGE_SLOTS.some((s) => s.slot === slot);
