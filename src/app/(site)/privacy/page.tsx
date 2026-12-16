import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy | TaleStream",
  description: "How TaleStream handles personal data.",
};

export default function PrivacyPage() {
  return (
    <main className="fade-up mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <article className="glass p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-tight text-fg sm:text-4xl">
          Privacy policy
        </h1>
        <p className="mt-3 text-sm text-muted">Placeholder. This is not the final policy yet.</p>
        <div className="mt-6 max-w-[65ch] space-y-5 leading-relaxed text-muted">
          <p>
            The full policy will be published before TaleStream has real viewers. It will say what
            we collect, why, how long we keep it, and how to ask for a copy or for deletion.
          </p>
          <p>
            For now, creating an account with an email and password stores your name, your email address
            and a scrambled (hashed) copy of your password. Signing in with Google shares your name,
            email address and profile picture with TaleStream. Your likes, saves and viewing progress are stored against that account.
          </p>
          <p>
            When you buy Premium, your name, email address, phone number and the amount go to Easebuzz,
            the company that handles the payment. You enter your card or UPI details on their page, and
            they never reach TaleStream. We keep a record of each order, but not your phone number.
          </p>
          <p>
            Questions are welcome, but the contact form is not connected yet.
          </p>
        </div>
      </article>
    </main>
  );
}
