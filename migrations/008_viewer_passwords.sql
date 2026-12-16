-- Email + password accounts for viewers (next to Google sign-in).
--   users.login_email   : lower-case email used to sign in with a password; NULL for Google-only accounts.
--                         Kept apart from users.email, which Google has verified and may repeat.
--   users.password_hash : bcrypt hash; NULL for Google-only accounts.
-- Idempotent and portable across MySQL 8 and MariaDB (information_schema guards).
SET NAMES utf8mb4;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE users
     ADD COLUMN login_email VARCHAR(255) NULL AFTER email,
     ADD COLUMN password_hash VARCHAR(100) NULL AFTER login_email,
     ADD UNIQUE KEY uq_users_login_email (login_email)',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'login_email');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
