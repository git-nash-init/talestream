/**
 * Default images that ship with the site. Order of preference everywhere: an image uploaded in the admin,
 * then the bundled default from here, then the generated artwork.
 */
import { BUNDLED_IMAGES } from "./bundledImages";
import { slugify } from "./filenames";

export const bundledImage = (key: string): string | null => BUNDLED_IMAGES[key] ?? null;

/** Slug of a genre name as the seed data writes it ("Family Drama" -> "family-drama"). */
export const genreSlug = (name: string): string => slugify(name, 80);

export const genreTileDefault = (name: string): string | null => bundledImage(`tile:genre:${genreSlug(name)}`);
export const genreBannerDefault = (name: string): string | null => bundledImage(`banner:genre:${genreSlug(name)}`);
