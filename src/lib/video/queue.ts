/**
 * In-process, restart-safe video processing queue (server only). Owned by MEDIA2.
 *
 * - Concurrency 1; each ffmpeg job runs `-threads 1` at low priority, so requests are never blocked.
 * - The DB is the source of truth: `processing_status = 'queued'` rows survive restarts and are
 *   picked up again by requeueUnfinished() (called from src/instrumentation.ts at server start).
 * - A job is claimed with a conditional UPDATE ('queued' -> 'processing'), so two server
 *   processes never work on the same file.
 * - Catalog cache tags cannot be revalidated from a background job (no request scope): finished
 *   jobs leave their show slugs in a pending set that admin route handlers flush
 *   (see takePendingRevalidations()).
 */
import { exec, isDbConfigured, query } from "@/lib/db/pool";
import { cleanupWorkDir } from "@/lib/storage";
import { processMedia } from "./process";

interface QueueState {
  pending: number[];
  current: number | null;
  running: boolean;
  slugs: Set<string>;
}
const g = globalThis as unknown as { __tsVideoQueue?: QueueState };
const st: QueueState = (g.__tsVideoQueue ??= { pending: [], current: null, running: false, slugs: new Set() });

export function isProcessing(mediaId: number): boolean {
  return st.current === mediaId;
}

export function queueSnapshot(): { current: number | null; pending: number[] } {
  return { current: st.current, pending: [...st.pending] };
}

/** Show slugs whose catalog cache should be revalidated (cleared by this call). */
export function takePendingRevalidations(): string[] {
  const out = [...st.slugs];
  st.slugs.clear();
  return out;
}

function push(mediaId: number) {
  if (st.current === mediaId || st.pending.includes(mediaId)) return;
  st.pending.push(mediaId);
  kick();
}

function kick() {
  if (st.running) return;
  st.running = true;
  setImmediate(() => {
    void drain();
  });
}

async function drain() {
  try {
    while (st.pending.length > 0) {
      const id = st.pending.shift()!;
      st.current = id;
      try {
        const res = await processMedia(id);
        for (const s of res.slugs) st.slugs.add(s);
      } catch (e) {
        console.error(`[video] job ${id} crashed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        st.current = null;
      }
      // Breathe between jobs.
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally {
    st.running = false;
    if (st.pending.length > 0) kick();
  }
}

/**
 * Mark a video 'queued' in the DB and add it to the in-process queue.
 * `force` re-queues 'ready' / 'failed' videos (reprocess); a row being processed is left alone.
 * Returns false when the row is not a ready video or is already processing.
 */
export async function enqueueProcessing(mediaId: number, opts: { force?: boolean } = {}): Promise<boolean> {
  const id = Number(mediaId);
  if (!Number.isSafeInteger(id) || id <= 0 || !isDbConfigured) return false;
  if (st.current === id) return false;
  const allowed = opts.force ? "('none','queued','ready','failed')" : "('none','queued')";
  const res = await exec(
    `UPDATE media_files SET processing_status = 'queued', processing_error = NULL
      WHERE id = ? AND kind = 'video' AND status = 'ready' AND processing_status IN ${allowed}`,
    [id],
  );
  if (res.affectedRows === 0) {
    // Already 'queued' with identical values still counts as matched on most servers; double-check.
    const rows = await query<{ processing_status: string }>(
      "SELECT processing_status FROM media_files WHERE id = ? AND kind = 'video' AND status = 'ready'",
      [id],
    );
    if (rows[0]?.processing_status !== "queued") return false;
  }
  push(id);
  return true;
}

/**
 * Server start: clear .work left-overs, turn interrupted 'processing' rows back into 'queued',
 * and queue every 'queued' video. Never throws.
 */
export async function requeueUnfinished(): Promise<number> {
  if (!isDbConfigured) return 0;
  try {
    if (!st.running && st.current === null) {
      const n = await cleanupWorkDir().catch(() => 0);
      if (n > 0) console.log(`[video] removed ${n} stale work file(s)`);
    }
    await exec(
      `UPDATE media_files SET processing_status = 'queued'
        WHERE kind = 'video' AND status = 'ready' AND processing_status = 'processing'`,
    );
    const rows = await query<{ id: number }>(
      `SELECT id FROM media_files
        WHERE kind = 'video' AND status = 'ready' AND processing_status = 'queued' ORDER BY id`,
    );
    for (const r of rows) push(Number(r.id));
    if (rows.length) console.log(`[video] re-queued ${rows.length} video(s) for processing`);
    return rows.length;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error(`[video] requeue failed${err.code ? ` (${err.code})` : ""}: ${(err.message ?? String(e)).split("\n")[0].slice(0, 200)}`);
    return 0;
  }
}
