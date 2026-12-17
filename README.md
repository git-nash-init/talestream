# TaleStream

**Live site:** https://talestream.creatorbyte.in

TaleStream is a streaming app for audiobooks, audio series, short video shows and one-minute bytes. Viewers browse the catalogue, play episodes in an audio or video player, and keep their likes, saves and progress. Admins manage shows, episodes, media files, genres and viewers from a protected panel at `/admin`.

## Stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS v4 with CSS-variable design tokens for dark and light themes; Fraunces and Hanken Grotesk fonts
- MySQL 8 or MariaDB 10.6+ through `mysql2` (no ORM). The schema lives in `migrations/`.
- Email and password (bcrypt) for viewers and admins; optional Google sign-in for viewers, shown when its keys are set
- Media files stored on disk under `STORAGE_DIR` and streamed from `/api/media/[id]` with HTTP Range support

## Local development

```bash
npm install
cp .env.example .env.local    # then fill in the values listed below
npm run dev
```

You need a reachable MySQL database. Migrations run automatically when the server starts.

## Environment variables

| Name | Purpose | Example placeholder |
| --- | --- | --- |
| `DB_HOST` | MySQL host | `127.0.0.1` |
| `DB_PORT` | MySQL port | `3306` |
| `DB_NAME` | Database name | `<db-name>` |
| `DB_USER` | Database user | `<db-user>` |
| `DB_PASSWORD` | Database password | `<db-password>` |
| `SESSION_SECRET` | Server secret for session handling | `<long-random-string>` |
| `SETUP_TOKEN` | One-time token that allows creating the first admin | `<long-random-string>` |
| `GOOGLE_CLIENT_ID` | OAuth client ID from Google Cloud Console | `<client-id>.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret from Google Cloud Console | `<client-secret>` |
| `APP_URL` | Public URL of the app, used to build OAuth redirects | `http://localhost:3000` in development |
| `STORAGE_DIR` | Folder for uploaded media | `./.storage` in development |

Generate secrets with a long random generator, for example `openssl rand -hex 32`. Never commit `.env*` files or put secrets in source code. In production, set `STORAGE_DIR` to a folder outside the deploy directory so uploads survive redeploys.

## Database migrations

- Files in `migrations/` are applied in name order (`001_init.sql`, `002_genres.sql`, ...) when the server starts.
- Each file runs once. Its name is recorded in `schema_migrations`.
- Write migrations to be idempotent (`CREATE TABLE IF NOT EXISTS`, `INSERT ... ON DUPLICATE KEY UPDATE`).
- Do not edit a migration that has already run. Add a new numbered file instead.

## Creating the first admin

1. Set `SETUP_TOKEN` to a long random value and start the app.
2. Open `/admin/setup`, enter the setup token, and choose the admin email and password.
3. Setup only works while no admin exists. Afterwards, remove `SETUP_TOKEN` from the environment.
4. Sign in at `/admin/login`.

## Demo content (optional)

```bash
node scripts/seed-demo.mjs          # prints what it would do and exits
node scripts/seed-demo.mjs --yes    # writes the sample shows and episodes
```

The seeder inserts the sample catalogue from `src/lib/data.ts` as drafts with no media, so the admin panel has something to show. It is manual and opt-in, skips rows that already exist, and needs the `DB_*` variables plus the dev dependency `typescript`.

## Uploads, renames and media access

- Uploads go through `/api/admin/upload` in 4 MB chunks. An interrupted upload can resume, and files are streamed to disk rather than held in memory.
- Accepted types: audio (MP3, M4A, WAV, OGG, WebM, FLAC), video (MP4, WebM, QuickTime) and cover images (JPEG, PNG, WebP, AVIF). Content is checked by its magic bytes, not just the extension. Size caps: audio 500 MB, video 4 GB, images 15 MB.
- Files are stored as `<show-slug>/ep-<nn>-<slug>.<ext>` for episodes and `covers/<show-slug>.<ext>` for cover art. Names are parsed from filenames such as `Show - 01 - Title.mp3` where possible.
- Renaming in the admin updates the database row and the file on disk in one transaction. The new name is slugified and must not collide with an existing file. If anything fails, both are rolled back.
- Deleting media marks the row as deleted and removes the file.
- Access: cover images are public. Audio and video of a published free episode are public. Paid episodes need a subscriber. Drafts need an admin.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `node scripts/seed-demo.mjs --yes` | Insert demo draft shows (optional) |

## Folder layout

```
migrations/        ordered SQL schema files (001_init.sql, 002_genres.sql)
scripts/           manual helper scripts (seed-demo.mjs)
docs/              design brief and backend contract
public/lottie/     Lottie animation files used for loading and empty states
src/
  app/             routes: browse pages, show and watch pages, admin, API routes
  components/      UI, player and admin components
  lib/
    db/            connection pool, queries, admin and media data access
    auth/          sessions, admin login and Google sign-in
    catalog.ts     catalogue facade used by pages
    data.ts        sample catalogue (demo seed data)
    filenames.ts   upload filename parsing and slugs
    storage.ts     media storage on disk
```

## Payments (Easebuzz)

Premium is bought at `/pricing` (`/subscribe` redirects there; buyers return to `/subscribe/done`). Set `EASEBUZZ_MERCHANT_KEY`, `EASEBUZZ_SALT` and `EASEBUZZ_ENV=prod`; without a key and salt, buying is off.

- Plans and prices: `src/lib/payments/plans.ts`. A plan is paid once and doesn't renew.
- Premium is added only after the server asks Easebuzz about the order (`settlePayment` in `src/lib/payments/payments.ts`). The return address and webhook only say which order to check.
- Webhook address for the Easebuzz dashboard: `<APP_URL>/api/payments/easebuzz/webhook`. Without it, unpaid orders from the last day are rechecked every few minutes.
- Refunds are made in the Easebuzz dashboard. Afterwards, turn the viewer off in Admin > Viewers.

## Admin logins

`node scripts/admin-sql.mjs someone@example.com` prints the SQL that creates an admin or resets a password. Run that SQL in phpMyAdmin.
