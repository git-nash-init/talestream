import mysql, { type Pool, type PoolConnection, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";

/**
 * Shared MySQL access. Hostinger rule: from the deployed app connect to 127.0.0.1:3306
 * (never the srvNNNN.hstgr.io host). Credentials come from env vars only.
 */
const g = globalThis as unknown as { __tsPool?: Pool };

export const isDbConfigured = Boolean(process.env.DB_NAME && process.env.DB_USER && process.env.DB_PASSWORD);

export function getPool(): Pool {
  if (!isDbConfigured) {
    throw new Error("Database is not configured: set DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD.");
  }
  if (!g.__tsPool) {
    g.__tsPool = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      waitForConnections: true,
      connectionLimit: 8,
      charset: "utf8mb4",
      timezone: "Z",
      dateStrings: false,
      namedPlaceholders: false,
    });
  }
  return g.__tsPool;
}

export async function query<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await getPool().query(sql, params);
  return rows as T[];
}

export async function queryOne<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function exec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [res] = await getPool().execute(sql, params as never[]);
  return res as ResultSetHeader;
}

/** Run several statements atomically. */
export async function tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
