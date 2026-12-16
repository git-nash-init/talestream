import { Suspense } from "react";
import TopNav from "@/components/TopNav";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import MiniPlayer from "@/components/MiniPlayer";

// Public site chrome: glass top bar, footer, floating mini player and the phone tab bar.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="h-16" />}>
        <TopNav />
      </Suspense>
      <main className="flex-1 pb-28 md:pb-10">{children}</main>
      <Footer />
      <Suspense fallback={null}>
        <MiniPlayer />
        <BottomNav />
      </Suspense>
    </>
  );
}
