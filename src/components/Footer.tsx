import Link from "next/link";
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
      <h3 className="font-display text-base font-semibold tracking-[-0.01em]">{title}</h3>
      <ul className="mt-3 space-y-0.5">
        {links.map((link) => (
          <li key={link.href + link.label}>
            <Link
              href={link.href}
              className="-mx-2 inline-flex min-h-11 min-w-11 items-center rounded-md px-2 text-sm text-muted transition-colors hover:text-fg"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ChipRow({ title, base, items }: { title: string; base: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-display text-base font-semibold tracking-[-0.01em]">{title}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((it) => (
          <li key={it}>
            <Link href={`${base}/${encodeURIComponent(it)}`} className="ts-chip">
              {it}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  return (
    <footer className="mt-12 px-3 pb-4 sm:px-6 md:mt-16 lg:px-10">
      <BrowseStyles />
      <div className="glass mx-auto max-w-[1600px] p-6 sm:p-8 lg:p-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div className="max-w-sm">
            <p className="font-display flex items-baseline text-[1.75rem] leading-none tracking-[-0.035em]">
              <span className="font-semibold">Tale</span>
              <span className="font-light">Stream</span>
              <span aria-hidden className="ml-0.5 size-1.5 rounded-full bg-accent" />
            </p>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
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

        <div className="mt-10 grid gap-8 border-t border-border pt-8 sm:grid-cols-2">
          <ChipRow title="Genres" base="/genre" items={genres} />
          <ChipRow title="Languages" base="/language" items={languages} />
        </div>

        <p className="mt-8 text-sm text-muted">© 2026 TaleStream</p>
      </div>
    </footer>
  );
}
