"use client";
import { useEffect, useState } from "react";
import { resolveShows, type ResolvedShow } from "./actions";

/**
 * Turns local slugs into catalog entries through the server action. `null` while loading or when
 * `items` itself is still unknown; the list keeps the input order.
 */
export function useResolved(items: { slug: string; episode?: number }[] | null): ResolvedShow[] | null {
  const key = items ? items.map((i) => `${i.slug}:${i.episode ?? ""}`).join("|") : null;
  const [state, setState] = useState<{ key: string | null; rows: ResolvedShow[] }>({ key: null, rows: [] });

  useEffect(() => {
    if (key === null || !items) return;
    if (!items.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ key, rows: [] });
      return;
    }
    let live = true;
    resolveShows(items)
      .then((rows) => live && setState({ key, rows }))
      .catch(() => live && setState({ key, rows: [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return key !== null && state.key === key ? state.rows : null;
}
