import type { NextConfig } from "next";

// Files read at runtime that the tracer cannot see (never imported):
// - migrations/*.sql: read by the migration runner (src/lib/db/migrate.ts, from instrumentation.ts)
// - the bundled ffmpeg / ffprobe binaries: spawned by the video pipeline (src/lib/video/ffmpeg.ts)
//   from <cwd>/node_modules. ffmpeg-static holds only the binary for the platform where
//   `npm install` ran (Linux x64 on the Hostinger build); ffprobe-static ships every platform,
//   so only the linux-x64 one is traced.
const RUNTIME_FILES = [
  "./migrations/**/*",
  "./node_modules/ffmpeg-static/ffmpeg",
  "./node_modules/ffmpeg-static/ffmpeg.exe",
  "./node_modules/ffmpeg-static/package.json",
  "./node_modules/ffprobe-static/bin/linux/x64/ffprobe",
  "./node_modules/ffprobe-static/package.json",
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Hostinger runs the standalone server output (same setup as the other Node sites on the account).
  output: "standalone",
  // The plans page used to live at /subscribe. /subscribe/done stays: Easebuzz sends buyers back there.
  redirects: async () => [
    { source: "/subscribe", destination: "/pricing", permanent: false },
    // audiobooks were taken off the site: old links land on the home page
    { source: "/audio-books", destination: "/popular", permanent: true },
  ],
  // Shared hosting has a small CPU/process budget: keep build workers low.
  experimental: { cpus: 2 },
  outputFileTracingIncludes: {
    "/": RUNTIME_FILES,
    "/**": RUNTIME_FILES,
  },
};

export default nextConfig;
