# TaleStream backend contract (read before touching code)

Next.js 16 (App Router, Cache Components ON, TypeScript, Tailwind v4). **This is not the Next.js you know**: read the relevant guide in `node_modules/next/dist/docs/` before using routing, caching (`"use cache"`, `cacheTag`, `revalidateTag`), `proxy.ts`, `cookies()`, `after()` etc. `params` / `searchParams` / `cookies()` are async. Anything dynamic must sit under `<Suspense>`.

Runs on Hostinger Node.js hosting (Business plan), MySQL on `127.0.0.1:3306`. No Supabase anywhere. No local MySQL exists in dev: write defensive code, typecheck with `node node_modules/typescript/bin/tsc --noEmit`, do not try to run against a database. Do not run `npm install` (installed: mysql2, bcryptjs, lottie-react, lucide-react, next, react, tailwind). If you need a package, say so in your report.

Other agents edit other files at the same time. **Only create/edit files you own.** `tsc` will show errors in other people's in-progress files: ignore them, fix only yours. Leftover `@supabase/*` imports in files you do not own are expected until the auth agent removes them.

## Shared files (already written, do not edit)
`migrations/001_init.sql` (schema) · `src/lib/db/pool.ts` (`query`, `queryOne`, `exec`, `tx`) · `src/lib/db/types.ts` (`ShowDTO`, `EpisodeDTO`, `MediaDTO`, `ViewerDTO`, `AdminDTO`, `ShowFilter`) · `src/lib/types.ts` · `src/lib/data.ts` (sample data + constants GENRES/LANGUAGES/MOST_SEARCHED) · `src/lib/catalog.ts` (async catalog facade used by pages) · `src/app/globals.css` + `src/app/layout.tsx` (tokens, glass, fonts, theme) · `src/components/ThemeToggle.tsx` · `src/components/Lottie.tsx` · `docs/DESIGN.md`.

## Ownership and interfaces

### Agent AUTH+DB (opus) owns
`src/lib/db/queries.ts`, `src/lib/db/cache.ts`, `src/lib/db/migrate.ts`, `src/instrumentation.ts`, `scripts/migrate.mjs`, `next.config.ts` (only to trace `migrations/**` and keep existing options), `src/proxy.ts`, `src/lib/auth/*`, `src/lib/useViewer.ts`, `src/app/api/auth/**`, `src/app/api/me/**`. Deletes: `src/lib/supabase/`, `src/lib/useUser.ts`, `src/middleware.ts` (if present), `src/app/auth/callback/`, `supabase/`, `src/app/login/actions.ts`, `.env.example` is rewritten (DB_*, SESSION_SECRET, SETUP_TOKEN, GOOGLE_CLIENT_ID/SECRET, APP_URL, STORAGE_DIR).

```ts
// src/lib/db/queries.ts (server only)
listShows(f: ShowFilter): Promise<ShowDTO[]>        getShowBySlug(slug, opts?: {includeDrafts?: boolean}): Promise<ShowDTO|null>
getShowById(id): Promise<ShowDTO|null>               listEpisodes(showId, opts?: {includeDrafts?}): Promise<EpisodeDTO[]>
getEpisode(showId, number): Promise<EpisodeDTO|null> listGenres(): Promise<{id:number;name:string;slug:string;count:number}[]>
topShows(n) newShows(n) similarShows(showId,n) searchShows(q,limit) incrementPlays(showId)
getProgress(userId, showId) setProgress(userId, showId, episode, positionSec)
listContinueWatching(userId, limit): Promise<{show: ShowDTO; episodeNumber:number; positionSec:number; updatedAt:string}[]>
toggleLike(userId, showId): Promise<boolean>   toggleSave(userId, showId): Promise<boolean>
listLiked(userId): Promise<ShowDTO[]>          listSaved(userId): Promise<ShowDTO[]>
// src/lib/db/cache.ts
revalidateCatalog(slug?: string): void   // call after any admin write; tags "shows", "show:<slug>", "genres"
// src/lib/auth/session.ts
getViewer(): Promise<ViewerDTO|null>      getAdmin(): Promise<AdminDTO|null>      requireAdmin(): Promise<AdminDTO>  // redirects to /admin/login
// src/lib/auth/admin.ts
hasAnyAdmin(): Promise<boolean>
loginAdmin(email, password, ip): Promise<{ok:true}|{ok:false;error:string}>   // sets cookie ts_admin, rate-limited via login_attempts
createFirstAdmin(setupToken, email, password): Promise<{ok:true}|{ok:false;error:string}> // only when no admin exists AND token === process.env.SETUP_TOKEN
logoutAdmin(): Promise<void>
// src/lib/useViewer.ts (client): useViewer(): { viewer: ViewerDTO|null; loading: boolean; signOut(): Promise<void> }
```
HTTP: `GET /api/auth/google?next=/path` (starts OAuth, validates `next` is a same-site relative path), `GET /api/auth/google/callback`, `POST /api/auth/logout`, `GET /api/me` → `{viewer: ViewerDTO|null}`, `POST /api/me/progress` `{slug, episode, positionSec}`, `POST /api/me/library` `{slug, action:"like"|"save"}` → `{on:boolean}`, `GET /api/me/library` → `{liked: ShowDTO[], saved: ShowDTO[]}`, `GET /api/search?q=` → `{shows: ShowDTO[]}` (public, rate-limited lightly).
Cookies: `ts_session` (viewer), `ts_admin` (admin); httpOnly, Secure in production, SameSite=Lax, random 32-byte token, only its sha256 stored in `sessions`. `src/proxy.ts` only does cheap cookie-presence redirects for `/my-profile` -> `/login?next=` and `/admin/**` (except `/admin/login`, `/admin/setup`) -> `/admin/login`; real checks are in server code. The migration runner runs pending `migrations/*.sql` once at server start from `instrumentation.ts` (idempotent, uses `schema_migrations`).

### Agent MEDIA (opus) owns
`src/lib/storage.ts`, `src/lib/filenames.ts`, `src/lib/db/media.ts`, `src/app/api/admin/upload/**`, `src/app/api/admin/media/**`, `src/app/api/media/**`, `src/components/admin/UploadDropzone.tsx`.
Files live under `process.env.STORAGE_DIR` (default `./.storage` in dev; in production a folder OUTSIDE the deploy dir, e.g. `/home/u340711497/storage/talestream`), laid out as `<show-slug>/ep-<nn>-<slug>.<ext>` and `covers/<show-slug>.<ext>`.
```ts
// src/lib/db/media.ts (server only)
listMedia(opts:{q?;kind?;limit?;offset?}): Promise<{items: MediaDTO[]; total:number}>   getMedia(id): Promise<MediaDTO|null>
renameMedia(id, newBaseName): Promise<MediaDTO>      // one transaction: DB row + fs.rename, slugified, collision-safe, no path traversal, rolls back on failure
attachMediaToEpisode(episodeId, mediaId) detachMedia(episodeId) setShowCover(showId, mediaId) deleteMedia(id) // soft-delete row, remove file
mediaUrl(id): string  // "/api/media/<id>"
// src/lib/filenames.ts (shared, pure)
slugify(s) parseEpisodeFilename(name): {show?:string; number?:number; title:string}|null   // "Show - 01 - Title.mp3", "01_title.mp3", "Ep 3 Title.mp4"
```
HTTP (all `/api/admin/*` call `requireAdmin()`, check `Origin` header equals own host on mutations): `POST /api/admin/upload/init` `{filename,size,mime}` → `{uploadId, chunkSize}`; `PUT /api/admin/upload/chunk?uploadId=&index=` raw body (stream to disk, never buffer whole file); `POST /api/admin/upload/complete` `{uploadId, durationSec?, showId?, episodeNumber?, as?: "episode"|"cover"}` → `MediaDTO`; `PATCH /api/admin/media/[id]` `{name}` rename; `DELETE /api/admin/media/[id]`; `GET /api/admin/media?q=&kind=&limit=&offset=` list. Public `GET /api/media/[id]` streams with HTTP Range (206), `Content-Type`, `Accept-Ranges`, `Cache-Control`; rules: image covers public; audio/video of a published free episode public; paid episode needs `getViewer()?.isSubscriber`; draft needs admin. Upload allow-list audio/mpeg,mp4,x-m4a,wav,ogg,webm,flac · video/mp4,webm,quicktime · image/jpeg,png,webp,avif with magic-byte check, size caps (audio 500 MB, video 4 GB, image 15 MB), safe names only.
`UploadDropzone` (client): props `{ accept: "audio"|"video"|"image"|"media"; multiple?: boolean; showId?: number; as?: "episode"|"cover"; onUploaded(m: MediaDTO): void }`; drag-drop + click, per-file progress, retry, resumable chunk upload (chunk 4 MB), reads duration in the browser, glass styling per `docs/DESIGN.md`, fully usable on a phone.

### Agent ADMIN UI (sonnet) owns
`src/app/admin/**`, `src/components/admin/*` (except UploadDropzone), `src/lib/db/admin.ts`.
```ts
// src/lib/db/admin.ts (server only; every function called only after requireAdmin())
getAdminStats() listAdminShows({q?,status?,limit?,offset?}) createShow(input) updateShow(id,input) deleteShow(id)
setShowGenres(showId, genreNames[]) upsertEpisode(showId, input) deleteEpisode(id) reorderEpisodes(showId, orderedEpisodeIds[])
createGenre(name) renameGenre(id,name) deleteGenre(id) listViewers({q?,limit?,offset?}) setSubscriber(userId, boolean) writeAudit(actor, action, target, meta?)
```
Pages: `/admin/login`, `/admin/setup`, `/admin` (dashboard), `/admin/shows`, `/admin/shows/new`, `/admin/shows/[id]` (edit show + episodes: bulk upload, drag-reorder, inline rename, free/paid, publish), `/admin/media`, `/admin/genres`, `/admin/viewers`. Server actions in `src/app/admin/actions.ts`: each starts with `requireAdmin()`, validates input, writes audit log, calls `revalidateCatalog(slug)`. Uses `UploadDropzone` and MEDIA's functions via imports exactly as specified above.

### Agent REDESIGN-BROWSE (sonnet) owns
`src/components/{TopNav,BottomNav,Footer,Shelf,ShowCard,Poster,HeroCarousel,Top10Row,SearchBox,LanguageMenu,SortableGrid,VerticalFeed}.tsx`, `src/components/SeeAll/*`, pages: `/`, `/popular`, `/audio-books`, `/originals`, `/new-hot`, `/explore`, `/genre/*`, `/language/*`, `/see-all/*`, `/tv`, `/bytes`. Reads data only via `@/lib/catalog` (async, server components) and `/api/search` (client search). Puts `ThemeToggle` in TopNav (desktop and mobile).

### Agent REDESIGN-WATCH (sonnet) owns
`src/app/show/**`, `src/app/watch/**`, `src/components/{EpisodeGrid,MiniPlayer,Paywall,ParentalLock}.tsx`, `src/components/Player/*`, `src/lib/progress.ts`, `src/app/login/page.tsx`, `src/app/my-profile/**`, `src/app/subscribe/**`. Viewer login is **Google only**: `/login` is a single "Continue with Google" button linking to `/api/auth/google?next=…` (no Supabase, no phone). Replace `useUser` with `useViewer` from `@/lib/useViewer`. Player keeps `SimulatedEngine` but gets its src from episode `mediaId` -> `/api/media/<id>` when present: add a real `HtmlMediaEngine` (`<audio>`/`<video>`) behind the existing `MediaEngine` interface and use it when `mediaId` exists, falling back to simulation otherwise. Progress: localStorage for guests, plus best-effort debounced `POST /api/me/progress` when a viewer is signed in. Reads data only via `@/lib/catalog`.

### Agent LOTTIE (sonnet) owns
`public/lottie/*.json` only.

### Agent CLEANUP (haiku) owns
`migrations/002_genres.sql`, `scripts/seed-demo.mjs`, `README.md`, static pages `src/app/{about,privacy,terms,cookies,help,contact,careers,creators}/page.tsx` (restyle to the glass tokens, responsive).

### Lead (me) does later
Re-point `src/lib/catalog.ts` at `db/queries.ts`, deploy, env vars, verification.
