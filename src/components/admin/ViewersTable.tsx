"use client";

import { useState, useTransition } from "react";
import { Users } from "lucide-react";
import { setSubscriberAction } from "@/app/admin/actions";
import { useToast } from "./AdminProviders";
import Switch from "./Switch";
import { EmptyState } from "./ui";
import { formatDate } from "./format";
import type { AdminViewer } from "./types";

export default function ViewersTable({ viewers, filtered }: { viewers: AdminViewer[]; filtered: boolean }) {
  if (viewers.length === 0) {
    return (
      <div className="panel overflow-hidden">
        <EmptyState
          icon={<Users size={22} aria-hidden />}
          title={filtered ? "No viewers match" : "No viewers yet"}
          body={filtered ? "Try a different name or email, or clear the filters." : "People appear here after they create an account or sign in on the site."}
        />
      </div>
    );
  }
  return (
    <div className="panel overflow-hidden">
      <div className="hidden border-b border-border px-4 py-2.5 text-[0.8125rem] font-semibold text-muted lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_8rem_9.5rem] lg:gap-4" aria-hidden>
        <span>Viewer</span>
        <span>Joined</span>
        <span>Last seen</span>
        <span>Subscriber</span>
      </div>
      <ul className="adm-list">
        {viewers.map((v) => (
          <ViewerRow key={v.id} v={v} />
        ))}
      </ul>
    </div>
  );
}

function ViewerRow({ v }: { v: AdminViewer }) {
  const toast = useToast();
  const [on, setOn] = useState(v.isSubscriber);
  const [seen, setSeen] = useState(v.isSubscriber);
  const [pending, start] = useTransition();
  if (seen !== v.isSubscriber) {
    setSeen(v.isSubscriber);
    setOn(v.isSubscriber);
  }

  const change = (next: boolean) => {
    const before = on;
    setOn(next);
    start(async () => {
      const res = await setSubscriberAction(v.id, next);
      if (res.ok) toast.success(res.message ?? "Saved.");
      else {
        setOn(before);
        toast.error(res.error);
      }
    });
  };

  return (
    <li className="px-3 py-3 lg:px-4">
      <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_8rem_9.5rem] lg:items-center lg:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {v.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.avatarUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-11 w-11 shrink-0 rounded-[var(--r-sm)] border border-border object-cover" />
          ) : (
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--r-sm)] border border-border bg-surface text-lg font-semibold" aria-hidden>
              {(v.name.trim()[0] ?? "?").toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold">{v.name}</p>
            <p className="truncate text-[0.8125rem] text-muted">{v.email ?? "No email on file"}</p>
            {v.premiumUntil && <p className="text-[0.8125rem] text-muted">Paid until {formatDate(v.premiumUntil)}</p>}
          </div>
        </div>
        <p className="text-sm tabular-nums text-muted">
          <span className="lg:hidden">Joined </span>
          {formatDate(v.createdAt)}
        </p>
        <p className="hidden text-sm tabular-nums text-muted lg:block">{v.lastLoginAt ? formatDate(v.lastLoginAt) : "Never"}</p>
        <div className="lg:justify-self-end">
          <Switch checked={on} onChange={change} busy={pending} label={`Subscriber: ${v.name}`} onText="Subscribed" offText="Free" />
        </div>
      </div>
    </li>
  );
}
