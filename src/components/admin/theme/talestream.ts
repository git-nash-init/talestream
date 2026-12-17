// Astryx theme for the admin panel. Every value points at the site's own tokens (src/app/globals.css),
// so light and dark follow <html data-theme>. After a change run:
//   npx --package @astryxdesign/cli@0.7.27 astryx theme build src/components/admin/theme/talestream.ts
import { defineTheme } from "@astryxdesign/core/theme";

export const talestreamTheme = defineTheme({
  name: "talestream",
  tokens: {
    "--color-accent": "var(--accent)",
    "--color-accent-muted": "var(--accent-soft)",
    "--color-on-accent": "var(--accent-ink)",
    "--color-text-accent": "var(--accent-text)",
    "--color-icon-accent": "var(--accent-text)",
    "--color-text-primary": "var(--fg)",
    "--color-text-secondary": "var(--muted)",
    "--color-icon-primary": "var(--fg)",
    "--color-icon-secondary": "var(--muted)",
    "--color-background-body": "var(--bg)",
    "--color-background-surface": "var(--surface)",
    "--color-background-card": "var(--surface)",
    "--color-background-popover": "var(--bg-solid)",
    "--color-background-muted": "var(--surface-2)",
    "--color-neutral": "var(--surface-2)",
    "--color-border": "var(--border)",
    "--color-border-control": "var(--line-strong)",
    "--color-border-emphasized": "var(--line-strong)",
    "--color-track": "var(--line-strong)",
    "--font-family-body": "var(--font-sans)",
    "--font-family-heading": "var(--font-sans)",
    "--radius-element": "var(--r-sm)",
    "--radius-inner": "2px",
    "--radius-container": "var(--r-md)",
    "--shadow-low": "none",
  },
});
