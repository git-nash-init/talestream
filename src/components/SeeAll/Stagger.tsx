import type { ReactNode } from "react";

/** Staggered fade-up wrapper: delays the entrance of each block by index (capped so long pages do not wait). */
export default function Stagger({ children, index = 0, step = 50 }: { children: ReactNode; index?: number; step?: number }) {
  return (
    <div className="fade-up" style={{ animationDelay: `${Math.min(index, 8) * step}ms` }}>
      {children}
    </div>
  );
}
