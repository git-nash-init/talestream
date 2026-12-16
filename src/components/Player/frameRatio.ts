"use client";
import { useSyncExternalStore } from "react";

/** Shape of the video frame: "reel" = 9:16 (Instagram Reels), "wide" = 16:9. Remembered in `ts:ratio`. */
export type FrameRatio = "reel" | "wide";

const KEY = "ts:ratio";
const EVENT = "ts:ratio-change";

let memory: FrameRatio = "reel"; // used only when localStorage is unavailable

function read(): FrameRatio {
  try {
    return localStorage.getItem(KEY) === "wide" ? "wide" : "reel";
  } catch {
    return memory;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function setFrameRatio(r: FrameRatio) {
  memory = r;
  try {
    localStorage.setItem(KEY, r);
  } catch {
    /* private mode: the choice lasts until reload (kept in `memory`) */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Reel by default; the viewer's last choice afterwards. */
export function useFrameRatio(): FrameRatio {
  return useSyncExternalStore(subscribe, read, () => "reel");
}
