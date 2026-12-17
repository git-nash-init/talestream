"use client";

import { useEffect } from "react";

// Time Machine scroll reporter.
//
// When this site is shown inside another page (the Time Machine on
// avinashthakur.com), tell that page which way the visitor is scrolling so it
// can move its timeline out of the way. Only the direction is sent. Does
// nothing when the site is opened on its own.
export function TimeMachineScroll() {
  useEffect(() => {
    if (window.parent === window) return undefined;

    const last = new WeakMap<object, number>();
    last.set(document, window.scrollY);

    const onScroll = (event: Event) => {
      const target = event.target as Document | Element | null;
      if (!target) return;
      const y = target === document ? window.scrollY : (target as Element).scrollTop;
      if (typeof y !== "number") return;
      const before = last.get(target);
      if (before === undefined) {
        last.set(target, y);
        return;
      }
      const moved = y - before;
      if (Math.abs(moved) < 8) return;
      last.set(target, y);
      window.parent.postMessage(
        { type: "time-machine:scroll", dir: moved > 0 ? "down" : "up" },
        "*",
      );
    };

    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  return null;
}
