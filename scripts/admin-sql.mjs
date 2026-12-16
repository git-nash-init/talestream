#!/usr/bin/env node
/**
 * Creates an admin login, or resets the password of an existing one, by printing the SQL for it.
 * Nothing is sent anywhere: paste the SQL into phpMyAdmin (your database -> SQL tab -> Go).
 *
 *   node scripts/admin-sql.mjs someone@example.com
 *
 * Press Enter at the password question to get a strong random password.
 */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";

const email = (process.argv[2] ?? "").trim().toLowerCase();
// the email goes into SQL, so only plain characters are accepted
if (!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]+$/.test(email) || email.length > 255) {
  console.error("Usage: node scripts/admin-sql.mjs someone@example.com");
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stderr });
const typed = await rl.question("Password (10+ characters, or press Enter to generate one): ");
rl.close();
const password = typed || randomBytes(12).toString("base64url");
if (password.length < 10 || Buffer.byteLength(password, "utf8") > 72) {
  console.error("The password must be 10 to 72 characters.");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
// the login goes to stderr, so stdout holds only the SQL
console.error(`\n1) Your login (save it now):\n\n   Email:    ${email}\n   Password: ${typed ? "(the one you typed)" : password}\n\n2) Paste this into phpMyAdmin -> SQL tab -> Go:\n`);
console.log(`INSERT INTO admins (email, password_hash, role) VALUES ('${email}', '${hash}', 'editor') ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash);`);
