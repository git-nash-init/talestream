import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Careers | TaleStream",
  description: "Careers at TaleStream.",
};

export default function CareersPage() {
  return (
    <TextPage title="Careers">
        <Prose>
          <p>
            When roles open, they will be listed here with a short description of the work and how to
            apply.
          </p>
        </Prose>

        <div className="mt-10 border-t border-border pt-6">
          <h2 className="text-[2rem]">No open roles right now</h2>
          <p className="mt-2 text-muted">Check back later. No sample listings are shown.</p>
        </div>
      </TextPage>
  );
}
