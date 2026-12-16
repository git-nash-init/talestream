# Long-video pipeline (1-2 hour videos, audio-only mode, chunked delivery)

Goal: viewers never download a whole video at once; audio mode loads ONLY a small audio file; quality is never reduced. Everything runs on the Hostinger Node server with bundled `ffmpeg-static` / `ffprobe-static` (already in package.json). **Never re-encode video.** Stream-copy only (cheap, lossless).

## What happens to an uploaded video
1. Upload (existing chunked uploader) -> `media_files` row kind `video`, `processing_status='queued'`.
2. Background worker (in-process, concurrency 1, `-threads 1`, never blocks requests):
   a. `ffprobe`: duration, codecs. Save `duration_sec`.
   b. **Faststart remux**: `ffmpeg -i in -c copy -movflags +faststart out.mp4` into `STORAGE_DIR/.work/`, then atomic rename over the original (so the browser gets the index first and can start/seek with small Range requests). Skip if already faststart or the container is not mp4/mov.
   c. **Audio-only track**: if the audio codec is AAC -> `-vn -c:a copy` to `.m4a`; otherwise `-vn -c:a aac -b:a 96k -ac 2` (audio only: cheap). Insert a `media_files` row (kind `audio`, `derived_from_id` = video id) and set `episodes.audio_media_id` for every episode using that video.
   d. `processing_status='ready'`. On any error: `failed` + short `processing_error`; the original video stays playable.
3. Survives restarts: on server start, `queued` and `processing` rows are re-queued (see `src/instrumentation.ts`). Needs free disk >= video size + 512 MB for the temporary remux: check before starting and fail with a clear message.

## MKV uploads
`.mkv` (Matroska) is accepted. Step 0 of the job converts it to `<same-base>.mp4` (video stream-copied, first audio track copied if AAC/MP3 else encoded to 192k AAC, subtitles and chapters dropped, faststart), switches the DB row to the new file (stored_name, rel_path, mime `video/mp4`, size, sha256) in one transaction, then deletes the `.mkv`. Only H.264, HEVC, AV1 and VP9 video are accepted (copying is lossless and cheap); anything else fails with a clear "re-encode to H.264" message. HEVC plays only on browsers with HEVC support (Safari, Edge); H.264 is universal.

## Schema (migration `migrations/003_video_pipeline.sql`, run once by the runner)
`media_files`: `processing_status ENUM('none','queued','processing','ready','failed') NOT NULL DEFAULT 'none'`, `processing_error VARCHAR(300) NULL`, `derived_from_id BIGINT UNSIGNED NULL` (FK media_files ON DELETE CASCADE). `episodes`: `audio_media_id BIGINT UNSIGNED NULL` (FK media_files ON DELETE SET NULL).

## Shared types (MEDIA2 edits `src/lib/db/types.ts` and `src/lib/catalog.ts`; others import)
`EpisodeDTO` and `CatalogEpisode` gain: `audioMediaId: number | null`, `processing: "none"|"queued"|"processing"|"ready"|"failed"`, `processingError: string | null` (status of the episode's VIDEO file). `MediaDTO` gains `processingStatus`, `processingError`, `derivedFromId: number | null`.

## Interfaces
- `src/lib/video/{ffmpeg,probe,process,queue}.ts` (MEDIA2): `getFfmpegPaths()`, `ffmpegHealth(): Promise<{ok:boolean;version?:string;error?:string}>` (logged once at server start as `[video] ffmpeg ok ...` / `[video] ffmpeg unavailable: ...` so it shows in the runtime log), `enqueueProcessing(mediaId)`, `requeueUnfinished()`.
- HTTP (admin only, same-origin check): `POST /api/admin/media/[id]/reprocess`; `GET /api/admin/media/status?ids=1,2,3` -> `{items:[{id,processingStatus,processingError,audioMediaId,durationSec}]}`.
- `GET /api/media/[id]` (exists): Range streaming. Derived audio rows follow the access rules of the episode that references them via `audio_media_id`. Keep `Accept-Ranges`, 206 responses, ETag; add `Cache-Control: public, max-age=86400, immutable`-style caching ONLY for public free media whose name changes on rename never (use ETag from sha256); private otherwise.
- Player (PLAYER2): audio mode requests ONLY `/api/media/<audioMediaId>`; video mode requests ONLY `/api/media/<mediaId>`. `preload="metadata"`, no eager buffering of the whole file, cancel the other mode's download when switching (`removeAttribute('src'); load()`), keep position and play state on switch, show buffering and a calm "Preparing audio..." state when `audioMediaId` is null and `processing` is queued/processing (then play the video file's audio as a fallback), never autoplay-download everything.
- Admin (ADMIN2): processing badges (Queued / Processing / Ready / Failed with reason), "Audio track ready" tick, Reprocess button, live refresh every 5 s while anything is queued/processing via the status endpoint, storage-used and queue cards on the dashboard, upload hint "Videos up to 10 GB; processing starts automatically".

## Limits
Video cap 10 GB (was 4 GB), audio 1 GB, image 15 MB. Chunk size stays 4 MiB. Streaming uses small pull-based reads (no whole-file buffering).
