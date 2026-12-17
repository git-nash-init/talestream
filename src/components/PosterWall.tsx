"use client";
import { useEffect, useState } from "react";

/**
 * Moving wall of posters (a looping, muted clip made from the supplied GIF) beside the sign-in form.
 * Decorative. People who ask for reduced motion, or whose browser cannot play it, get the still first frame.
 */
export default function PosterWall() {
  const [still, setStill] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(mq.matches);
    const on = () => setStill(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-ink">
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/media/subscribe-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          preload="auto"
          poster="/media/subscribe-bg.jpg"
          tabIndex={-1}
        >
          <source src="/media/subscribe-bg.webm" type="video/webm" />
          <source src="/media/subscribe-bg.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  );
}
