import type { Metadata } from "next";
import TextPage from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Contact us | TaleStream",
  description: "Contact TaleStream. The form on this page is a demo.",
};

const fieldClass = "field mt-2 block w-full px-4 py-3 text-base";

export default function ContactPage() {
  return (
    <TextPage title="Contact us" intro="Tell us what is going on and we will read it when the form is live.">

        <div
          role="note"
          className="border-l-4 border-accent pl-4 font-medium"
        >
          Demo only. This form does not submit anything, and nothing you type leaves your browser.
        </div>

        <form className="mt-8 space-y-6" aria-describedby="demo-note">
          <div className="grid gap-6 sm:grid-cols-2">
            <label className="block font-medium">
              Name
              <input type="text" name="name" placeholder="Your name" className={fieldClass} />
            </label>
            <label className="block font-medium">
              Email
              <input type="email" name="email" placeholder="you@example.com" className={fieldClass} />
            </label>
          </div>

          <label className="block font-medium">
            Topic
            <select name="topic" defaultValue="general" className={fieldClass}>
              <option value="general">General question</option>
              <option value="account">Account</option>
              <option value="playback">Playback</option>
              <option value="abuse">Report abuse</option>
            </select>
          </label>

          <label className="block font-medium">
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
      </TextPage>
  );
}
