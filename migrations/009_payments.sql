-- Paid Premium (Easebuzz).
--   users.premium_until : UTC end of the paid time; NULL when nothing was ever bought.
--                         users.is_subscriber stays the admin's own switch and has no end date.
--   payments            : one row per checkout. amount and months are copied from the plan at that moment,
--                         so later price changes never affect an order already placed.
-- Idempotent and portable across MySQL 8 and MariaDB (information_schema guards).
SET NAMES utf8mb4;

SET @s = (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE users ADD COLUMN premium_until DATETIME NULL AFTER is_subscriber',
  'DO 0')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'premium_until');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  txnid VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  plan VARCHAR(20) NOT NULL,
  months TINYINT UNSIGNED NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  status ENUM('created','failed','paid') NOT NULL DEFAULT 'created',
  gateway_status VARCHAR(40) NULL,
  easebuzz_id VARCHAR(64) NULL,
  created_at DATETIME NOT NULL,
  checked_at DATETIME NULL,
  paid_at DATETIME NULL,
  UNIQUE KEY uq_payments_txnid (txnid),
  KEY ix_payments_user (user_id),
  KEY ix_payments_open (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
