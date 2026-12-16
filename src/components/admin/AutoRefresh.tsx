"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { POLL_MS } from "./types";

/**
 * Re-fetches the server-rendered page every 5 s, but only while `active` is true (something is queued or
 * processing). Does nothing when idle, and pauses while the tab is hidden. Renders nothing.
 */
export default function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    let timer: number | undefined;
    const tick = () => {
      if (!document.hidden) router.refresh();
    };
    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(tick, POLL_MS);
    };
    const onVisibility = () => {
      if (document.hidden) window.clearInterval(timer);
      else {
        tick();
        start();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) start();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, router]);

  return null;
}
