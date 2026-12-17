import type { Metadata } from "next";
import TextPage, { Prose } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Cookie policy | TaleStream",
  description: "The cookies TaleStream sets and why.",
};

export default function CookiesPage() {
  return (
    <TextPage title="Cookie policy">
        <Prose>
          <p>
            TaleStream only sets cookies it needs to work. When you sign in, it sets a
            session cookie (<code className="text-fg">ts_session</code>). Admins signing in to the
            panel get a separate session cookie. Both are HTTP-only and are removed when you sign out
            or when they expire.
          </p>
          <p>
            Your theme choice, and your viewing progress when you are not signed in, are kept in your
            browser&rsquo;s local storage rather than in cookies.
          </p>
          <p>There are no advertising cookies in this build.</p>
        </Prose>
      </TextPage>
  );
}
