"use client";
import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import ArtWall from "@/components/Player/ArtWall";
import { useViewer } from "@/lib/useViewer";

/**
 * Only same-site relative paths survive: no absolute URLs, no "//host", no backslashes, never back into /login.
 * (The server validates again before redirecting; this just keeps our own link honest.)
 */
function safeNext(raw: string | null): string {
  if (!raw) return "/";
  let v = raw;
  try {
    v = decodeURIComponent(raw);
  } catch {
    return "/";
  }
  if (!v.startsWith("/") || v.startsWith("//") || /[\u0000-\u001f\\]/.test(v)) return "/";
  if (v.startsWith("/login") || v.startsWith("/api/")) return "/";
  return v;
}

const ERRORS: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. Nothing was changed.",
  state: "That sign-in link expired. Please try again.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<Shell><div className="skeleton h-72 w-full" /></Shell>}>
      <LoginCard />
    </Suspense>
  );
}

function LoginCard() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const err = params.get("error");
  const { viewer, loading } = useViewer();

  // already signed in: carry on to where they were going
  useEffect(() => {
    if (!loading && viewer) router.replace(next);
  }, [viewer, loading, next, router]);

  return (
    <Shell>
      <p className="font-display text-xl font-semibold tracking-[-0.01em]">
        TaleStream<span className="text-accent">.</span>
      </p>
      <h1 className="font-display mt-6 text-[clamp(2rem,5.5vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.02em]">
        Pick up the story where you left it
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Sign in to keep your place in every episode, and your saved and liked shows, on every device you listen on.
      </p>

      {err && (
        <div role="alert" className="fade-up mt-5 flex items-start gap-3 rounded-[var(--r-md)] border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          <TriangleAlert size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent" />
          <p className="leading-snug">{ERRORS[err] ?? "We couldn't sign you in. Please try again."}</p>
        </div>
      )}

      {/* plain anchor on purpose: this is a redirect endpoint, not a page to prefetch */}
      <a
        href={`/api/auth/google?next=${encodeURIComponent(next)}`}
        className="btn mt-7 w-full !min-h-14 bg-fg text-bg text-base [@media(hover:hover)]:hover:opacity-90"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-white">
          <GoogleMark />
        </span>
        Continue with Google
      </a>

      <p className="mt-4 text-center text-[13px] leading-relaxed text-muted">
        New here? An account is created the first time you sign in. By continuing you agree to the{" "}
        <Link href="/terms" className="text-fg underline decoration-fg/30 underline-offset-4">Terms</Link> and{" "}
        <Link href="/privacy" className="text-fg underline decoration-fg/30 underline-offset-4">Privacy Policy</Link>.
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-[calc(100dvh-4rem)] items-center justify-center overflow-hidden px-4 py-10">
      <ArtWall />
      <div className="glass-strong fade-up w-full max-w-[26rem] p-6 sm:p-8">
        <Link href="/" aria-label="Back to home" className="icon-btn -ml-2 -mt-2 mb-1 text-muted">
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        {children}
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
