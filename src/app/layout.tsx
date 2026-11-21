import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";
import TopNav from "@/components/TopNav";
import BottomNav from "@/components/BottomNav";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "TaleStream – Audiobooks, Series & Podcasts",
  description: "Stream audiobooks, audio series and short video shows.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-bg text-fg">
        <TopNav />
        <main className="flex-1 pb-24 md:pb-10">{children}</main>
        <BottomNav />
      </body>
    </html>
  );
}
