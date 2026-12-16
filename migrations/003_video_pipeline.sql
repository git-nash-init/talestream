-- Long-video pipeline (docs/VIDEO.md): processing state on media_files, derived audio-only
-- tracks, and episodes.audio_media_id.
-- Idempotent and portable across MySQL 8 and MariaDB: every change is guarded by an
-- information_schema check (MySQL has no ADD COLUMN IF NOT EXISTS), so a partly applied
-- run can simply be run again. The runner records this file in schema_migrations.
SET NAMES utf8mb4;

-- media_files.processing_status / processing_error / derived_from_id (+ FK + index)
SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE media_files
     ADD COLUMN processing_status ENUM(''none'',''queued'',''processing'',''ready'',''failed'') NOT NULL DEFAULT ''none'' AFTER status,
     ADD COLUMN processing_error VARCHAR(300) NULL AFTER processing_status,
     ADD COLUMN derived_from_id BIGINT UNSIGNED NULL AFTER processing_error',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media_files' AND COLUMN_NAME = 'processing_status');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE media_files ADD CONSTRAINT fk_media_derived FOREIGN KEY (derived_from_id) REFERENCES media_files(id) ON DELETE CASCADE',
  'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media_files' AND CONSTRAINT_NAME = 'fk_media_derived');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE media_files ADD INDEX idx_media_processing (kind, processing_status)',
  'DO 0')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media_files' AND INDEX_NAME = 'idx_media_processing');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- episodes.audio_media_id (+ FK)
SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE episodes ADD COLUMN audio_media_id BIGINT UNSIGNED NULL AFTER media_id',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'episodes' AND COLUMN_NAME = 'audio_media_id');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE episodes ADD CONSTRAINT fk_ep_audio_media FOREIGN KEY (audio_media_id) REFERENCES media_files(id) ON DELETE SET NULL',
  'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'episodes' AND CONSTRAINT_NAME = 'fk_ep_audio_media');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Videos uploaded before this migration get processed once (faststart + audio track).
-- The worker re-queues 'queued' rows at server start.
UPDATE media_files SET processing_status = 'queued'
 WHERE kind = 'video' AND status = 'ready' AND processing_status = 'none';
