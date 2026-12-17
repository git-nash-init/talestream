import Link from "next/link";

/** The page for addresses that lead nowhere. */
export default function NotFoundView() {
  return (
    <section className="on-hoard flex min-h-[70dvh] items-center">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-16 sm:px-6 lg:px-10">
        <h1 className="max-w-[12ch] text-[clamp(3rem,9vw,8rem)] leading-[0.95]">This page isn&apos;t showing</h1>
        <p className="mt-6 max-w-[44ch] text-lg leading-relaxed">The address may have a typo, or the show may have been taken down.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary !min-h-13 !px-6">
            Go to the home page
          </Link>
          <Link href="/explore" className="btn btn-ghost !min-h-13 !px-6">
            Search stories
          </Link>
        </div>
      </div>
    </section>
  );
}
