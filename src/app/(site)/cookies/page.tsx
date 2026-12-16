import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookie policy | TaleStream",
  description: "The cookies TaleStream sets and why.",
};

export default function CookiesPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Cookie policy
        </h1>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            TaleStream only sets cookies it needs to work. When you sign in with Google, it sets a
            session cookie (<code className="text-fg">ts_session</code>). Admins signing in to the
            panel get a separate session cookie. Both are HTTP-only and are removed when you sign out
            or when they expire.
          </p>
          <p>
            Your theme choice, and your viewing progress when you are not signed in, are kept in your
            browser&rsquo;s local storage rather than in cookies.
          </p>
          <p>There are no advertising cookies in this build.</p>
        </div>
      </article>
    </main>
  );
}
