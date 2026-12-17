import Link from "next/link";
import Wordmark from "./Wordmark";
import BrowseStyles from "./SeeAll/BrowseStyles";

type FooterLink = { label: string; href: string };

const general: FooterLink[] = [
  { label: "Pricing", href: "/pricing" },
  { label: "Help & Support", href: "/help" },
  { label: "Contact us", href: "/contact" },
  { label: "Studio for Creators", href: "/creators" },
];

const company: FooterLink[] = [
  { label: "About us", href: "/about" },
  { label: "Careers", href: "/careers" },
  { label: "Team", href: "/about#team" },
];

const browse: FooterLink[] = [
  { label: "Audiobooks", href: "/audio-books" },
  { label: "Originals", href: "/originals" },
  { label: "TV", href: "/tv" },
  { label: "Bytes", href: "/bytes" },
];

const legal: FooterLink[] = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Cookie Policy", href: "/cookies" },
  { label: "Report Abuse", href: "/contact" },
];

const genres = ["Drama", "Comedy", "Thriller", "Romance", "Crime", "Horror"];
const languages = ["Hindi", "English", "Tamil", "Telugu", "Bengali", "Marathi"];

function LinkColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title}>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2">
        {links.map((link) => (
          <li key={link.href + link.label}>
            <Link href={link.href} className="inline-flex min-h-11 items-center text-muted underline-offset-4 transition-colors hover:text-fg hover:underline md:min-h-9">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function LinkRow({ title, base, items }: { title: string; base: string; items: string[] }) {
  return (
    <nav aria-label={title} className="flex flex-wrap items-baseline gap-x-5">
      <h3 className="w-24 shrink-0 font-semibold">{title}</h3>
      {items.map((it) => (
        <Link key={it} href={`${base}/${encodeURIComponent(it)}`} className="inline-flex min-h-11 items-center text-muted underline-offset-4 transition-colors hover:text-fg hover:underline md:min-h-9">
          {it}
        </Link>
      ))}
    </nav>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-border bg-surface max-md:pb-[var(--bottomnav-h,3.5rem)]">
      <BrowseStyles />
      <div className="mx-auto max-w-[1600px] px-4 py-12 text-[15px] sm:px-6 md:py-16 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] lg:gap-16">
          <div>
            <Wordmark className="text-[2.5rem]" />
            <p className="mt-4 max-w-sm leading-relaxed text-muted">
              Audiobooks, audio series and short video shows in Hindi, English and a handful of other languages. Pick up a story on your phone, finish it on your laptop.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
            <LinkColumn title="General" links={general} />
            <LinkColumn title="Company" links={company} />
            <LinkColumn title="Browse" links={browse} />
            <LinkColumn title="Legal" links={legal} />
          </div>
        </div>

        <div className="mt-10 space-y-2 border-t border-border pt-6">
          <LinkRow title="Genres" base="/genre" items={genres} />
          <LinkRow title="Languages" base="/language" items={languages} />
        </div>
        <p className="mt-8 text-sm text-muted">© 2026 TaleStream</p>
      </div>
    </footer>
  );
}
