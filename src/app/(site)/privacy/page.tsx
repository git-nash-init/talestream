import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Privacy policy | TaleStream",
  description: "How TaleStream handles personal data.",
};

export default function PrivacyPage() {
  return (
    <TextPage title="Privacy policy">
        <p className="mb-6 border-l-4 border-accent pl-4 font-medium">Placeholder. This is not the final policy yet.</p>
        <Prose>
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
        </Prose>
      </TextPage>
  );
}
