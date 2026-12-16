-- Video framing + hero:
--   media_files.video_w/h + crop_x/y/w/h : size of the video and the detected picture area inside it
--                                           (e.g. a portrait clip baked into a 16:9 file with black side bars)
--   episodes.video_fit                    : 'fit' = show the whole picture, 'fill' = crop to fill the frame
--   shows.hero_focus_x / hero_focus_y     : where the home-page hero image is anchored (0-100 %)
-- Preview clips (8 s, muted) are stored as derived kind='video' rows (derived_from_id = the full video).
-- Idempotent and portable across MySQL 8 and MariaDB (information_schema guards).
SET NAMES utf8mb4;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE media_files
     ADD COLUMN video_w SMALLINT UNSIGNED NULL AFTER derived_from_id,
     ADD COLUMN video_h SMALLINT UNSIGNED NULL AFTER video_w,
     ADD COLUMN crop_x SMALLINT UNSIGNED NULL AFTER video_h,
     ADD COLUMN crop_y SMALLINT UNSIGNED NULL AFTER crop_x,
     ADD COLUMN crop_w SMALLINT UNSIGNED NULL AFTER crop_y,
     ADD COLUMN crop_h SMALLINT UNSIGNED NULL AFTER crop_w',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media_files' AND COLUMN_NAME = 'video_w');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE episodes ADD COLUMN video_fit ENUM(''fit'',''fill'') NOT NULL DEFAULT ''fit'' AFTER audio_media_id',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'episodes' AND COLUMN_NAME = 'video_fit');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE shows
     ADD COLUMN hero_focus_x TINYINT UNSIGNED NOT NULL DEFAULT 50,
     ADD COLUMN hero_focus_y TINYINT UNSIGNED NOT NULL DEFAULT 40',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shows' AND COLUMN_NAME = 'hero_focus_x');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Videos that were already processed get one more pass (picture-area detection + preview clip).
-- The worker re-queues 'queued' rows at server start; remux and audio extraction are cheap on a second run.
UPDATE media_files SET processing_status = 'queued'
 WHERE kind = 'video' AND status = 'ready' AND derived_from_id IS NULL
   AND processing_status = 'ready' AND crop_w IS NULL;
