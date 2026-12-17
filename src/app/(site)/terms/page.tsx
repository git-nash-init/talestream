import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Terms and conditions | TaleStream",
  description: "The terms for using TaleStream.",
};

export default function TermsPage() {
  return (
    <TextPage title="Terms and conditions">
        <p className="mb-6 border-l-4 border-accent pl-4 font-medium">Placeholder. These terms are not binding yet.</p>
        <Prose>
          <p>
            Titles, artwork and descriptions on the site may be sample material. Do not treat them as
            real releases.
          </p>
          <p>
            The final terms will cover accounts, acceptable use, content rights and paid access.
          </p>
        </Prose>
      </TextPage>
  );
}
