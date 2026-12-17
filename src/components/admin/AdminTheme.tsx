import "@astryxdesign/core/astryx.css";
import "./theme/talestream.css";
import type { ReactNode } from "react";

/**
 * Gives the admin's Astryx components the site's own colours. The built theme is plain CSS scoped to this
 * attribute. Astryx's <Theme> provider is left out on purpose: at the root it takes over <html data-theme>
 * (and removes it on unmount), which would fight ThemeToggle.
 */
export default function AdminTheme({ children }: { children: ReactNode }) {
  return (
    <div data-astryx-theme="talestream" className="contents">
      {children}
    </div>
  );
}
