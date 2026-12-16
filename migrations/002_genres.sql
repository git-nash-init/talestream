-- Genres from the sample catalogue (GENRES in src/lib/data.ts) plus "Information".
-- Idempotent: re-running updates sort_order and keeps existing ids.
-- The migration runner records this file in schema_migrations; this file does not touch that table.
SET NAMES utf8mb4;

INSERT INTO genres (name, slug, sort_order) VALUES
  ('Drama',         'drama',         0),
  ('Romance',       'romance',       1),
  ('Crime',         'crime',         2),
  ('Thriller',      'thriller',      3),
  ('Horror',        'horror',        4),
  ('Comedy',        'comedy',        5),
  ('Fantasy',       'fantasy',       6),
  ('Family Drama',  'family-drama',  7),
  ('Business',      'business',      8),
  ('Career',        'career',        9),
  ('Health',        'health',        10),
  ('Lifestyle',     'lifestyle',     11),
  ('Historical',    'historical',    12),
  ('Motivation',    'motivation',    13),
  ('Science',       'science',       14),
  ('Feel Good',     'feel-good',     15),
  ('Information',   'information',   16)
ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order);
