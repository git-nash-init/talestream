#!/usr/bin/env node
/*
 * Demo seeder (manual, opt-in, never run automatically).
 *
 * Inserts the sample shows and episodes from src/lib/data.ts as DRAFT rows with
 * no media, so the admin panel has something to show. Idempotent: shows are
 * matched by slug and episodes by (show, number); existing rows are left alone.
 * It does not touch schema_migrations and publishes nothing.
 *
 *   node scripts/seed-demo.mjs          prints the plan and exits without writing
 *   node scripts/seed-demo.mjs --yes    performs the writes
 *
 * Env: DB_HOST (default 127.0.0.1), DB_PORT (default 3306), DB_NAME, DB_USER, DB_PASSWORD
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Reads our own src/lib/data.ts: transpile it with the project's TypeScript compiler
// and import the result. The file only holds constants and pure functions.
async function loadSample() {
  let ts;
  try {
    ts = require("typescript");
  } catch {
    throw new Error("The typescript package is needed to read src/lib/data.ts. Install dev dependencies first.");
  }
  const source = await readFile(path.join(root, "src", "lib", "data.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const config = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD || "",
};

const { SHOWS, GENRES, episodesFor } = await loadSample();
const genreNames = [...new Set([...GENRES, ...SHOWS.flatMap((s) => s.genres)])];
const episodeTotal = SHOWS.reduce((n, s) => n + episodesFor(s).length, 0);

console.log("TaleStream demo seed");
console.log(`Target:  ${config.user || "(DB_USER unset)"}@${config.host}:${config.port}/${config.database || "(DB_NAME unset)"}`);
console.log(`Plan:    ensure ${genreNames.length} genres, insert up to ${SHOWS.length} draft shows and ${episodeTotal} draft episodes.`);
console.log("         Rows are created with status 'draft' and no media. Existing slugs and episode numbers are skipped.");

if (!process.argv.includes("--yes")) {
  console.log("\nNot writing anything. Re-run with --yes to seed the database.");
  process.exit(1);
}
if (!config.database || !config.user) {
  console.error("DB_NAME and DB_USER must be set.");
  process.exit(1);
}

const conn = await mysql.createConnection({ ...config, charset: "utf8mb4" });
const stats = { genresAdded: 0, showsAdded: 0, showsSkipped: 0, episodesAdded: 0 };

try {
  await conn.beginTransaction();

  const [genreRows] = await conn.query("SELECT id, name FROM genres");
  const genreIds = new Map(genreRows.map((r) => [r.name, r.id]));
  let sortOrder = genreRows.length;
  for (const name of genreNames) {
    if (genreIds.has(name)) continue;
    const [res] = await conn.execute(
      "INSERT INTO genres (name, slug, sort_order) VALUES (?, ?, ?)",
      [name, slugify(name), sortOrder++],
    );
    genreIds.set(name, res.insertId);
    stats.genresAdded++;
  }

  for (const show of SHOWS) {
    const slug = slugify(show.title);
    const [existing] = await conn.execute("SELECT id FROM shows WHERE slug = ?", [slug]);

    let showId;
    if (existing.length) {
      showId = existing[0].id;
      stats.showsSkipped++;
    } else {
      const [res] = await conn.execute(
        `INSERT INTO shows (slug, title, description, kind, language, rating, plays, is_free, is_new, hue, episode_minutes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
        [
          slug, show.title, show.description, show.kind, show.language, show.rating, show.plays,
          show.isFree ? 1 : 0, show.isNew ? 1 : 0, show.hue, show.episodeMinutes,
        ],
      );
      showId = res.insertId;
      stats.showsAdded++;
      for (const g of show.genres) {
        const gid = genreIds.get(g);
        if (gid) {
          await conn.execute("INSERT IGNORE INTO show_genres (show_id, genre_id) VALUES (?, ?)", [showId, gid]);
        }
      }
    }

    // Episodes are filled in for new and existing shows alike, so a re-run tops up gaps.
    const [have] = await conn.execute("SELECT number FROM episodes WHERE show_id = ?", [showId]);
    const haveNumbers = new Set(have.map((r) => r.number));
    for (const ep of episodesFor(show)) {
      if (haveNumbers.has(ep.number)) continue;
      await conn.execute(
        "INSERT INTO episodes (show_id, number, title, duration_sec, is_free, status) VALUES (?, ?, ?, ?, ?, 'draft')",
        [showId, ep.number, ep.title, ep.durationSec, ep.isFree ? 1 : 0],
      );
      stats.episodesAdded++;
    }
  }

  await conn.commit();
} catch (err) {
  await conn.rollback();
  throw err;
} finally {
  await conn.end();
}

console.log("\nDone:", stats);
