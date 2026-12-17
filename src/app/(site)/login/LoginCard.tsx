"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LoaderCircle, TriangleAlert } from "lucide-react";
import PosterWall from "@/components/PosterWall";
import Wordmark from "@/components/Wordmark";
import { useViewer } from "@/lib/useViewer";
import { signInAction, signUpAction, type FormState } from "./actions";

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
  cancelled: "Google sign-in was cancelled. Nothing was changed.",
  state: "That sign-in link expired. Please try again.",
  expired: "That sign-in link expired. Please try again.",
  unavailable: "Google sign-in isn't available right now. Use your email and password instead.",
};

type Mode = "in" | "up";

export default function LoginCard({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const buying = next.startsWith("/pricing?buy=");
  const err = params.get("error");
  const { viewer, loading } = useViewer();
  const [mode, setMode] = useState<Mode>("in");

  // already signed in: carry on to where they were going
  useEffect(() => {
    if (!loading && viewer) router.replace(next);
  }, [viewer, loading, next, router]);

  return (
    <Shell>
      <h1 className="text-[clamp(2.25rem,4vw,3.25rem)] leading-[1.02]">
        {buying ? "Sign in to get Premium" : "Pick up the story where you left it"}
      </h1>
      <p className="mt-4 leading-relaxed text-muted">
        {buying
          ? "Premium is added to your account, so it works on every device you sign in on. After you sign in, you go straight to payment."
          : "Sign in to keep your place in every episode, and your saved and liked shows, on every device."}
      </p>

      {err && (
        <div role="alert" className="fade-up mt-5 flex items-start gap-3 rounded-[var(--r-md)] border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          <TriangleAlert size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent" />
          <p className="leading-snug">{ERRORS[err] ?? "We couldn't sign you in. Please try again."}</p>
        </div>
      )}

      <div role="group" aria-label="Sign in or create an account" className="tabs mt-8">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className="tab"
          >
            {m === "in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      {/* keyed: switching tabs starts clean, without the other form's error */}
      <EmailForm key={mode} mode={mode} />

      {googleEnabled && (
        <>
          <div className="mt-5 flex items-center gap-3 text-[13px] text-muted">
            <span aria-hidden className="h-px flex-1 bg-[var(--border)]" />
            or
            <span aria-hidden className="h-px flex-1 bg-[var(--border)]" />
          </div>
          {/* plain anchor on purpose: this is a redirect endpoint, not a page to prefetch */}
          <a
            href={`/api/auth/google?next=${encodeURIComponent(next)}`}
            className="btn mt-5 w-full !min-h-12 bg-fg text-bg text-base [@media(hover:hover)]:hover:opacity-90"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white">
              <GoogleMark />
            </span>
            Continue with Google
          </a>
        </>
      )}

      <p className="mt-4 text-center text-[13px] leading-relaxed text-muted">
        By continuing you agree to the{" "}
        <Link href="/terms" className="text-fg underline decoration-fg/30 underline-offset-4">Terms</Link> and{" "}
        <Link href="/privacy" className="text-fg underline decoration-fg/30 underline-offset-4">Privacy Policy</Link>.
      </p>
    </Shell>
  );
}

const inputClass = "field mt-2 block h-12 w-full px-4 text-base";

function EmailForm({ mode }: { mode: Mode }) {
  const up = mode === "up";
  const { refresh } = useViewer();
  // Wrapped in a client function on purpose: React then holds a submit made before hydration and replays it.
  // Passing the server action directly lets the browser post the form itself, and Next answers that post on a
  // partially prerendered page without its static shell (a blank page).
  const [state, action, pending] = useActionState<FormState, FormData>((prev, fd) => (up ? signUpAction(prev, fd) : signInAction(prev, fd)), null);
  // React clears uncontrolled fields after an action: keep what was typed when sign-in fails
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const done = state?.ok === true;

  // the cookie is set: load the viewer, and LoginCard carries on to `next`
  useEffect(() => {
    if (done) void refresh();
  }, [done, refresh]);

  return (
    <form action={action} className="mt-6 space-y-5">
      {state && !state.ok && (
        <p role="alert" className="flex items-start gap-2.5 rounded-[var(--r-sm)] border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm leading-snug">
          <TriangleAlert size={17} strokeWidth={1.75} className="mt-px shrink-0 text-accent" aria-hidden />
          {state.error}
        </p>
      )}
      {up && (
        <label className="block font-medium">
          Name
          <input name="name" type="text" autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
      )}
      <label className="block font-medium">
        Email
        <input name="email" type="email" inputMode="email" autoComplete={up ? "email" : "username"} autoCapitalize="none" spellCheck={false} required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </label>
      <div>
        <label htmlFor="viewer-password" className="block font-medium">
          Password
        </label>
        <div className="relative mt-2">
          <input
            id="viewer-password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete={up ? "new-password" : "current-password"}
            required
            minLength={up ? 10 : undefined}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={up ? "viewer-password-hint" : undefined}
            className="field block h-12 w-full pl-4 pr-12 text-base"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center rounded-[var(--r-sm)] text-muted hover:text-fg"
          >
            {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
        {up && (
          <p id="viewer-password-hint" className="mt-1.5 text-[13px] text-muted">
            At least 10 characters. Keep it somewhere safe: it can&apos;t be reset by email yet.
          </p>
        )}
      </div>
      <button type="submit" disabled={pending || done} className="btn btn-primary w-full !min-h-12 text-base disabled:opacity-60">
        {(pending || done) && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
        {up ? "Create account" : "Sign in"}
      </button>
    </form>
  );
}

/** Form on the left, the poster wall on the right (a strip above the form on phones). */
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex flex-col px-4 py-6 sm:px-10 lg:order-none lg:px-16">
        <Link href="/" aria-label="TaleStream home" className="inline-flex min-h-11 w-fit items-center gap-2">
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden className="text-muted" />
          <Wordmark />
        </Link>
        <div className="fade-up mx-auto my-auto w-full max-w-[28rem] py-10">{children}</div>
      </div>
      <div className="relative max-lg:hidden">
        <PosterWall />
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
