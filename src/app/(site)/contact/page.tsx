import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact us | TaleStream",
  description: "Contact TaleStream. The form on this page is a demo.",
};

const fieldClass = "glass-input mt-2 block w-full px-4 py-3 text-base";

export default function ContactPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Contact us
        </h1>
        <p className="mt-3 max-w-[65ch] leading-relaxed text-muted">
          Tell us what is going on and we will read it when the form is live.
        </p>

        <div
          role="note"
          className="glass-pill mt-6 px-4 py-3 text-sm text-fg"
        >
          Demo only. This form does not submit anything, and nothing you type leaves your browser.
        </div>

        <form className="mt-8 space-y-6" aria-describedby="demo-note">
          <div className="grid gap-6 sm:grid-cols-2">
            <label className="block text-sm font-medium text-fg">
              Name
              <input type="text" name="name" placeholder="Your name" className={fieldClass} />
            </label>
            <label className="block text-sm font-medium text-fg">
              Email
              <input type="email" name="email" placeholder="you@example.com" className={fieldClass} />
            </label>
          </div>

          <label className="block text-sm font-medium text-fg">
            Topic
            <select name="topic" defaultValue="general" className={fieldClass}>
              <option value="general">General question</option>
              <option value="account">Account</option>
              <option value="playback">Playback</option>
              <option value="abuse">Report abuse</option>
            </select>
          </label>

          <label className="block text-sm font-medium text-fg">
            Message
            <textarea name="message" rows={6} placeholder="How can we help?" className={fieldClass} />
          </label>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled
              className="btn btn-primary cursor-not-allowed opacity-60"
            >
              Send message
            </button>
            <span id="demo-note" className="text-sm text-muted">
              Disabled in the demo.
            </span>
          </div>
        </form>
      </article>
    </main>
  );
}
