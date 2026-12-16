-- Admin-managed site images (page banners). slot = a fixed key from src/lib/siteImages.ts,
-- e.g. 'banner:audiobooks', 'banner:language:Hindi'. No row / NULL media_id = generated artwork.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS site_images (
  slot VARCHAR(100) NOT NULL PRIMARY KEY,
  media_id BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_site_image_media FOREIGN KEY (media_id) REFERENCES media_files(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
