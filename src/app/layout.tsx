import type { Metadata, Viewport } from "next";
import { Fraunces, Hanken_Grotesk, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { TimeMachineScroll } from "../components/TimeMachineScroll";

// Display: Fraunces (warm, high-contrast serif) for titles. UI: Hanken Grotesk. Hindi: Noto Sans Devanagari.
const display = Fraunces({ variable: "--f-display", subsets: ["latin"], axes: ["opsz"], display: "swap" });
const sans = Hanken_Grotesk({ variable: "--f-sans", subsets: ["latin"], display: "swap" });
const deva = Noto_Sans_Devanagari({ variable: "--f-deva", subsets: ["devanagari"], display: "swap" });

export const metadata: Metadata = {
  title: "TaleStream – Audiobooks, Series & Podcasts",
  description: "Stream audiobooks, audio series and short video shows.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efeae3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0a0d" },
  ],
};

// Runs before first paint: applies saved theme (or the system preference) so there is no flash.
const THEME_SCRIPT = `try{var t=localStorage.getItem('ts:theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){}`;

// Root layout is intentionally bare (fonts, theme, html/body). The public site chrome lives in (site)/layout.tsx
// and the admin panel brings its own shell, so neither inherits the other's navigation.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${display.variable} ${sans.variable} ${deva.variable} h-full`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <TimeMachineScroll />
        {children}
      </body>
    </html>
  );
}
