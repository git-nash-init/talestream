-- Optional cover image per genre (admin: Genres -> Cover). NULL = generated artwork.
-- Idempotent and portable across MySQL 8 and MariaDB (guarded by information_schema checks).
SET NAMES utf8mb4;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE genres ADD COLUMN cover_media_id BIGINT UNSIGNED NULL AFTER sort_order',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'genres' AND COLUMN_NAME = 'cover_media_id');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE genres ADD CONSTRAINT fk_genre_cover FOREIGN KEY (cover_media_id) REFERENCES media_files(id) ON DELETE SET NULL',
  'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'genres' AND CONSTRAINT_NAME = 'fk_genre_cover');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
