import { Suspense } from "react";
import TopNav from "@/components/TopNav";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import MiniPlayer from "@/components/MiniPlayer";

// Public site chrome: top bar, footer, mini player and the phone tab bar.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="h-[6.8125rem] lg:h-[4.625rem]" />}>
        <TopNav />
      </Suspense>
      <main className="flex-1 pb-24 md:pb-20">{children}</main>
      <Footer />
      <Suspense fallback={null}>
        <MiniPlayer />
        <BottomNav />
      </Suspense>
    </>
  );
}
