/**
 * Runs once per server start (Next.js instrumentation hook). Applies pending DB migrations
 * before the server takes traffic, then (in the background) checks ffmpeg and re-queues
 * unfinished video jobs. Never throws: a down/unconfigured database or a missing ffmpeg is
 * logged and the app still starts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.SKIP_MIGRATIONS === "1") {
    console.log("[migrate] SKIP_MIGRATIONS=1, not running migrations");
  } else {
    try {
      const { runMigrations } = await import("./lib/db/migrate");
      // Never block startup for more than 90 s.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          console.warn("[migrate] still running after 90 s, continuing startup");
          resolve();
        }, 90_000);
      });
      try {
        await Promise.race([runMigrations(), timeout]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (e) {
      console.error(`[migrate] runner crashed: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }

  // Orders whose buyer never came back to the site.
  try {
    (await import("./lib/payments/payments")).watchOpenPayments();
  } catch (e) {
    console.error(`[payments] could not start the recheck: ${e instanceof Error ? e.message : "unknown"}`);
  }

  // Video pipeline (docs/VIDEO.md): fire-and-forget so startup is never delayed.
  void startVideoPipeline();
}

async function startVideoPipeline() {
  try {
    const { ffmpegHealth } = await import("./lib/video/ffmpeg");
    const h = await ffmpegHealth();
    if (h.ok) console.log(`[video] ffmpeg ok ${h.version ?? ""} (${h.ffmpeg}; ffprobe ${h.ffprobe ?? "not found, using ffmpeg to probe"})`);
    else console.error(`[video] ffmpeg unavailable: ${h.error ?? "unknown error"}`);
  } catch (e) {
    console.error(`[video] ffmpeg unavailable: ${e instanceof Error ? e.message : "unknown error"}`);
  }
  try {
    const { requeueUnfinished } = await import("./lib/video/queue");
    await requeueUnfinished();
  } catch (e) {
    console.error(`[video] could not start the processing queue: ${e instanceof Error ? e.message : "unknown"}`);
  }
}
