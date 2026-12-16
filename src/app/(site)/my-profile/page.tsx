import { Suspense } from "react";
import ProfileClient from "./ProfileClient";

export const metadata = { title: "My Space | TaleStream" };

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-4 md:px-8 md:pt-8" aria-busy="true" aria-label="Loading My Space">
      <div className="glass-strong flex items-center gap-5 p-5 sm:p-7">
        <div className="skeleton h-20 w-20 !rounded-full" />
        <div className="flex-1">
          <div className="skeleton h-4 w-20" />
          <div className="skeleton mt-3 h-9 w-52" />
        </div>
      </div>
      <div className="skeleton mt-8 h-7 w-48" />
      <div className="skeleton mt-3 h-[7.25rem] w-[19rem] !rounded-[var(--r-lg)]" />
    </div>
  );
}

export default function MyProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileClient />
    </Suspense>
  );
}
