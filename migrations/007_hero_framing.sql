-- Home hero image controls per show:
--   hero_fit  : 'contain' = the whole poster is visible (default), 'cover' = fill the banner (crop)
--   hero_zoom : size of the poster in 'contain' mode, 50-100 (% of the banner height)
-- Also: preview clips carry the picture-area numbers of their source video, and untouched shows
-- (hero_focus_x still at the old default 50) move the poster to the right-hand side of the banner.
-- Idempotent and portable across MySQL 8 and MariaDB.
SET NAMES utf8mb4;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE shows
     ADD COLUMN hero_fit ENUM(''contain'',''cover'') NOT NULL DEFAULT ''contain'',
     ADD COLUMN hero_zoom TINYINT UNSIGNED NOT NULL DEFAULT 100',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shows' AND COLUMN_NAME = 'hero_fit');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- first run only (hero_fit was just added): shift untouched shows to the right
UPDATE shows SET hero_focus_x = 75 WHERE hero_focus_x = 50 AND hero_fit = 'contain'
  AND NOT EXISTS (SELECT 1 FROM schema_migrations WHERE name = '007_hero_framing.sql');

-- preview clips copy the picture area of the video they were cut from
UPDATE media_files p JOIN media_files s ON s.id = p.derived_from_id
   SET p.video_w = s.video_w, p.video_h = s.video_h, p.crop_x = s.crop_x, p.crop_y = s.crop_y,
       p.crop_w = s.crop_w, p.crop_h = s.crop_h
 WHERE p.kind = 'video' AND p.derived_from_id IS NOT NULL AND p.video_w IS NULL AND s.video_w IS NOT NULL;
