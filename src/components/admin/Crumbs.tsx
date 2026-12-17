"use client";

import Link from "next/link";
import { BreadcrumbItem, Breadcrumbs } from "@astryxdesign/core/Breadcrumbs";

export interface Crumb {
  label: string;
  href?: string;
}

/** Trail back to the dashboard. */
export default function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <Breadcrumbs>
      <BreadcrumbItem href="/admin" as={Link}>
        Dashboard
      </BreadcrumbItem>
      {crumbs.map((c, i) => (
        <BreadcrumbItem key={`${c.label}-${i}`} href={c.href} as={c.href ? Link : undefined} isCurrent={!c.href}>
          {c.label}
        </BreadcrumbItem>
      ))}
    </Breadcrumbs>
  );
}
