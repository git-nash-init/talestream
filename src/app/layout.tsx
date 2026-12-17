import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Latin, Rozha_One } from "next/font/google";
import "./globals.css";
import { TimeMachineScroll } from "../components/TimeMachineScroll";

// Display: Rozha One, the fat poster face, drawn for Latin and Devanagari together. Text: Anek, the same in both scripts.
const display = Rozha_One({ variable: "--f-display", weight: "400", subsets: ["latin", "devanagari"], display: "swap" });
const sans = Anek_Latin({ variable: "--f-sans", subsets: ["latin"], display: "swap" });
const deva = Anek_Devanagari({ variable: "--f-deva", subsets: ["devanagari"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://talestream.creatorbyte.in"),
  title: "TaleStream – Short Series & Original Stories",
  description: "Stream short video series, original stories and one-minute bytes.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#14110f" },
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
