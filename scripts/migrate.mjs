#!/usr/bin/env node
/*
 * Apply pending migrations/*.sql (file-name order) and record them in schema_migrations.
 * Same logic as src/lib/db/migrate.ts, which runs automatically at server start.
 * Safe to run any number of times.
 *
 *   node --env-file=.env.local scripts/migrate.mjs      (Node 20.6+)
 *   DB_NAME=... DB_USER=... DB_PASSWORD=... node scripts/migrate.mjs
 *
 * Env: DB_HOST (default 127.0.0.1), DB_PORT (default 3306), DB_NAME, DB_USER, DB_PASSWORD
 * Exit code: 0 on success / nothing to do, 1 on failure.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "migrations");
const LOCK = "talestream_migrations";
const FILE_RE = /^\d+[\w.-]*\.sql$/;

const describe = (e) => {
  const msg = String(e?.message ?? e).split("\n")[0].slice(0, 300);
  return e?.code ? `${e.code}: ${msg}` : msg;
};

async function main() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_NAME || !DB_USER || !DB_PASSWORD) {
    console.error("[migrate] set DB_NAME, DB_USER and DB_PASSWORD (and DB_HOST/DB_PORT if not 127.0.0.1:3306)");
    return 1;
  }
  const files = (await readdir(dir)).filter((f) => FILE_RE.test(f)).sort();

  let conn;
  try {
    conn = await mysql.createConnection({
      host: DB_HOST || "127.0.0.1",
      port: Number(DB_PORT || 3306),
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
      charset: "utf8mb4",
      multipleStatements: true,
      connectTimeout: 8000,
    });
  } catch (e) {
    console.error(`[migrate] cannot connect to database: ${describe(e)}`);
    return 1;
  }

  try {
    const [lock] = await conn.query("SELECT GET_LOCK(?, 60) AS l", [LOCK]);
    if (Number(lock[0]?.l) !== 1) {
      console.error("[migrate] could not acquire migration lock (another instance running?)");
      return 1;
    }
    try {
      await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(100) PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      const [rows] = await conn.query("SELECT name FROM schema_migrations");
      const done = new Set(rows.map((r) => String(r.name)));
      let applied = 0;
      for (const file of files) {
        if (done.has(file)) {
          console.log(`[migrate] = ${file} (already applied)`);
          continue;
        }
        const sql = await readFile(path.join(dir, file), "utf8");
        const t = Date.now();
        try {
          await conn.query(sql);
          await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
        } catch (e) {
          console.error(`[migrate] FAILED ${file}: ${describe(e)}`);
          return 1;
        }
        applied++;
        console.log(`[migrate] + ${file} applied in ${Date.now() - t} ms`);
      }
      console.log(applied ? `[migrate] done, ${applied} applied` : "[migrate] schema up to date");
      return 0;
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [LOCK]).catch(() => {});
    }
  } finally {
    await conn.end().catch(() => {});
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`[migrate] unexpected error: ${describe(e)}`);
    process.exit(1);
  },
);
