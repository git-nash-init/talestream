"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { loginAction, setupAction } from "@/app/admin/actions";
import { LIMITS, type AuthFormState } from "./types";

function ErrorBanner({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-[var(--r-sm)] border border-border bg-accent/10 px-3 py-2.5 text-sm">
      <CircleAlert size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

function PasswordField({
  id,
  name,
  label,
  autoComplete,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  value?: string;
  onChange?: (v: string) => void;
  describedBy?: string;
}) {
  const [show, setShow] = useState(false);
  const controlled = value !== undefined;
  return (
    <div>
      <label htmlFor={id} className="adm-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          required
          maxLength={LIMITS.password}
          className="glass-input adm-input !pr-12"
          aria-describedby={describedBy}
          {...(controlled ? { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(e.target.value) } : {})}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-fg"
        >
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

// The actions are wrapped in client functions so a submit made before hydration is held and replayed by React;
// a native post to a partially prerendered page comes back blank (see LoginCard).
export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>((prev, fd) => loginAction(prev, fd), null);
  return (
    <form action={action} className="glass space-y-5 p-6 md:p-8">
      <div>
        <h1 className="font-display text-[clamp(1.6rem,5vw,2rem)] leading-tight">Sign in</h1>
        <p className="mt-1 text-[0.9375rem] text-muted">Admin panel for TaleStream.</p>
      </div>
      {state?.error && <ErrorBanner message={state.error} />}
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="login-email" className="adm-label">
          Email
        </label>
        <input id="login-email" name="email" type="email" autoComplete="username" required maxLength={LIMITS.email} className="glass-input adm-input" inputMode="email" autoCapitalize="none" spellCheck={false} />
      </div>
      <PasswordField id="login-password" name="password" label="Password" autoComplete="current-password" />
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending && <LoaderCircle size={18} className="adm-spin" aria-hidden />} Sign in
      </button>
    </form>
  );
}

/** 0 to 4, plus a short plain-language hint. */
function strength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: "Use at least 10 characters." };
  if (pw.length < 10) return { score: 1, label: `${10 - pw.length} more ${10 - pw.length === 1 ? "character" : "characters"} needed.` };
  let s = 1;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  s = Math.min(4, s);
  return { score: s, label: ["", "Acceptable. Longer is safer.", "Good.", "Strong.", "Very strong."][s] };
}

export function SetupForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>((prev, fd) => setupAction(prev, fd), null);
  const [pw, setPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const st = strength(pw);
  const mismatch = confirmPw.length > 0 && confirmPw !== pw;
  return (
    <form action={action} className="glass space-y-5 p-6 md:p-8">
      <div>
        <h1 className="font-display text-[clamp(1.6rem,5vw,2rem)] leading-tight">Set up your admin account</h1>
        <p className="mt-1 text-[0.9375rem] text-muted">This only appears once. After this, the page is closed and you sign in as usual.</p>
      </div>
      {state?.error && <ErrorBanner message={state.error} />}
      <div>
        <label htmlFor="setup-token" className="adm-label">
          Setup code
        </label>
        <input id="setup-token" name="token" type="password" autoComplete="off" required maxLength={LIMITS.setupToken} className="glass-input adm-input" aria-describedby="setup-token-hint" spellCheck={false} />
        <p id="setup-token-hint" className="adm-hint">
          The SETUP_TOKEN value from your server settings.
        </p>
      </div>
      <div>
        <label htmlFor="setup-email" className="adm-label">
          Your email
        </label>
        <input id="setup-email" name="email" type="email" autoComplete="username" required maxLength={LIMITS.email} className="glass-input adm-input" inputMode="email" autoCapitalize="none" spellCheck={false} />
      </div>
      <div>
        <PasswordField id="setup-password" name="password" label="Password" autoComplete="new-password" value={pw} onChange={setPw} describedBy="setup-strength" />
        <div className="mt-2" id="setup-strength">
          <div className="flex gap-1.5" aria-hidden>
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${st.score >= i ? "bg-accent" : "bg-surface-2"}`} />
            ))}
          </div>
          <p className="adm-hint" aria-live="polite">
            {st.label} A mix of letters, numbers and symbols helps.
          </p>
        </div>
      </div>
      <div>
        <PasswordField id="setup-confirm" name="confirm" label="Repeat the password" autoComplete="new-password" value={confirmPw} onChange={setConfirmPw} />
        {mismatch && <p className="adm-error">The two passwords do not match yet.</p>}
      </div>
      <button type="submit" className="btn btn-primary w-full" disabled={pending || mismatch || pw.length < 10}>
        {pending && <LoaderCircle size={18} className="adm-spin" aria-hidden />} Create account
      </button>
    </form>
  );
}
