"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { ShowCardBody } from "../ShowCard";
import Rail from "./Rail";
import type { Show } from "@/lib/types";

const KEY = "talestream:reminders";

export default function ComingSoon({ title, shows }: { title: string; shows: Show[] }) {
  const [set, setSet] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSet(JSON.parse(raw));
    } catch {}
  }, []);

  const toggle = (slug: string) => {
    setSet((prev) => {
      const next = prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  if (!shows.length) return null;
  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 sm:py-5 lg:px-10" aria-label={title}>
      <h2 className="font-display mb-2 text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
      <Rail label={title}>
        {shows.map((s, i) => {
          const on = set.includes(s.slug);
          return (
            <div key={s.slug} className="fade-up w-44 shrink-0 snap-start sm:w-48" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Link href={`/show/${s.slug}`} className="group block rounded-[var(--r-md)]">
                <ShowCardBody show={s} />
              </Link>
              <p className="mt-3 text-sm font-medium tabular-nums">In {(i % 6) * 3 + 2} days</p>
              <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted">{s.description}</p>
              <button
                type="button"
                onClick={() => toggle(s.slug)}
                aria-pressed={on}
                data-active={on}
                className="ts-chip mt-3 w-full justify-center"
              >
                {on ? <BellRing size={15} className="ts-wiggle" aria-hidden /> : <Bell size={15} aria-hidden />}
                {on ? "Reminder set" : "Remind me"}
              </button>
            </div>
          );
        })}
      </Rail>
    </section>
  );
}
