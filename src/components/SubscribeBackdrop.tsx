"use client";
import { useEffect, useState } from "react";

/**
 * Animated poster wall behind the subscribe page (a looping, muted clip made from the supplied GIF).
 * Purely decorative. Dark scrims in the page colour keep every word readable in both themes.
 * People who ask for reduced motion (or whose browser cannot play it) get the still first frame.
 */
export default function SubscribeBackdrop() {
  const [still, setStill] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(mq.matches);
    const on = () => setStill(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-black">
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
      {/* readability: an even wash, a heavier one behind the words on wide screens, and a melt into the page at the bottom */}
      <div className="absolute inset-0 bg-bg/60" />
      <div className="absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/60 to-transparent max-lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-b from-bg/35 via-transparent to-bg" />
    </div>
  );
}
