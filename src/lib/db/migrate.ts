/**
 * Migration runner (server only). Applies pending migrations/*.sql in file-name order and
 * records each in `schema_migrations`. Idempotent and safe on every start: a MySQL named lock
 * serialises concurrent instances, already-applied files are skipped, and any failure is
 * logged and swallowed so the server keeps running.
 *
 * Invoked from src/instrumentation.ts at server start; scripts/migrate.mjs is the CLI twin.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

const LOCK = "talestream_migrations";
const FILE_RE = /^\d+[\w.-]*\.sql$/;

function describe(e: unknown): string {
  const err = e as { code?: string; message?: string };
  const msg = (err?.message ?? String(e)).split("\n")[0].slice(0, 300);
  return err?.code ? `${err.code}: ${msg}` : msg;
}

export interface MigrateResult {
  applied: string[];
  skipped: number;
  error?: string;
}

export async function runMigrations(dir = path.join(process.cwd(), "migrations")): Promise<MigrateResult> {
  const out: MigrateResult = { applied: [], skipped: 0 };
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_NAME || !DB_USER || !DB_PASSWORD) {
    console.warn("[migrate] database not configured (DB_NAME/DB_USER/DB_PASSWORD), skipping migrations");
    out.error = "not configured";
    return out;
  }

  let files: string[];
  try {
    files = (await readdir(dir)).filter((f) => FILE_RE.test(f)).sort();
  } catch (e) {
    console.error(`[migrate] cannot read migrations directory ${dir}: ${describe(e)}`);
    out.error = "no migrations dir";
    return out;
  }

  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: DB_HOST || "127.0.0.1",
      port: Number(DB_PORT || 3306),
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
      charset: "utf8mb4",
      multipleStatements: true, // migration files contain several statements; files are trusted repo content
      connectTimeout: 8000,
    });

    const [lockRows] = await conn.query<mysql.RowDataPacket[]>(`SELECT GET_LOCK(?, 60) AS l`, [LOCK]);
    if (Number(lockRows[0]?.l) !== 1) {
      console.warn("[migrate] another instance holds the migration lock, skipping");
      out.error = "locked";
      return out;
    }

    try {
      await conn.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           name VARCHAR(100) PRIMARY KEY,
           applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
         ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      );
      const [rows] = await conn.query<mysql.RowDataPacket[]>(`SELECT name FROM schema_migrations`);
      const done = new Set(rows.map((r) => String(r.name)));

      for (const file of files) {
        if (done.has(file)) {
          out.skipped++;
          continue;
        }
        const sql = await readFile(path.join(dir, file), "utf8");
        const started = Date.now();
        try {
          await conn.query(sql);
          await conn.query(`INSERT INTO schema_migrations (name) VALUES (?)`, [file]);
        } catch (e) {
          console.error(`[migrate] FAILED ${file}: ${describe(e)} (later migrations not applied)`);
          out.error = `${file} failed`;
          break;
        }
        out.applied.push(file);
        console.log(`[migrate] applied ${file} in ${Date.now() - started} ms`);
      }
    } finally {
      await conn.query(`SELECT RELEASE_LOCK(?)`, [LOCK]).catch(() => {});
    }

    if (!out.error) {
      console.log(
        out.applied.length
          ? `[migrate] done: ${out.applied.length} applied, ${out.skipped} already up to date`
          : `[migrate] schema up to date (${out.skipped} migrations)`,
      );
    }
    return out;
  } catch (e) {
    console.error(`[migrate] database unavailable, migrations not run: ${describe(e)}`);
    out.error = "db unavailable";
    return out;
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}
