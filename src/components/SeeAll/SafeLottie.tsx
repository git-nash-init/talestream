"use client";
import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";

/**
 * Same API as `@/components/Lottie` (name, loop, autoplay, className, label) but defensive:
 * normalises the lottie-react default export (ESM/CJS interop), caches each JSON, respects
 * prefers-reduced-motion, and renders nothing (never throws) if the file or the player fails.
 */
type PlayerProps = { animationData?: object; src?: object; loop?: boolean; autoplay?: boolean; className?: string };

/** lottie-react 3.x exposes a named `Lottie` taking `src`; 2.x exposes a default taking `animationData`. */
let playerPromise: Promise<{ Comp: ComponentType<PlayerProps>; v3: boolean } | null> | null = null;
function loadPlayer() {
  playerPromise ??= import("lottie-react")
    .then((m) => {
      const mod = m as unknown as { Lottie?: unknown; default?: unknown };
      const ok = (c: unknown) => typeof c === "function" || (!!c && typeof c === "object" && "$$typeof" in (c as object));
      if (ok(mod.Lottie)) return { Comp: mod.Lottie as ComponentType<PlayerProps>, v3: true };
      let c: unknown = mod.default ?? mod;
      for (let i = 0; i < 2 && c && typeof c === "object" && "default" in (c as object); i++) c = (c as { default: unknown }).default;
      return ok(c) ? { Comp: c as ComponentType<PlayerProps>, v3: false } : null;
    })
    .catch(() => null);
  return playerPromise;
}

const cache = new Map<string, Promise<object | null>>();
function loadJson(name: string) {
  if (!cache.has(name)) {
    cache.set(
      name,
      fetch(`/lottie/${name}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<object>) : null))
        .catch(() => null),
    );
  }
  return cache.get(name)!;
}

class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function SafeLottie({
  name,
  loop = true,
  autoplay = true,
  className = "",
  label,
}: {
  name: string;
  loop?: boolean;
  autoplay?: boolean;
  className?: string;
  label?: string;
}) {
  const [data, setData] = useState<object | null>(null);
  const [Player, setPlayer] = useState<{ Comp: ComponentType<PlayerProps>; v3: boolean } | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let live = true;
    loadJson(name).then((j) => live && j && setData(j));
    loadPlayer().then((p) => live && p && setPlayer(() => p));
    return () => {
      live = false;
    };
  }, [name]);

  return (
    <span className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {data && Player && (
        <Quiet>
          {Player.v3 ? (
            <Player.Comp src={data} loop={loop && !reduced} autoplay={autoplay && !reduced} className="h-full w-full" />
          ) : (
            <Player.Comp animationData={data} loop={loop && !reduced} autoplay={autoplay && !reduced} />
          )}
        </Quiet>
      )}
    </span>
  );
}
