import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "About | TaleStream",
  description: "What TaleStream is, and what is still in progress.",
};

export default function AboutPage() {
  return (
    <TextPage title="About TaleStream">
        <Prose>
          <p>
            TaleStream brings audiobooks, audio series, short video shows and one-minute bytes into
            one catalogue. You can browse without an account. Sign in to keep your likes,
            saves and your place in each show.
          </p>
          <p>
            Some titles here are sample entries used while the catalogue is being built. Their names,
            artwork and descriptions do not refer to real releases.
          </p>
        </Prose>
      </TextPage>
  );
}
