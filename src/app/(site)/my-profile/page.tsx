import { Suspense } from "react";
import ProfileClient from "./ProfileClient";

export const metadata = { title: "My Space | TaleStream" };

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-8 sm:px-6 md:pt-12 lg:px-10" aria-busy="true" aria-label="Loading My Space">
      <div className="flex items-center gap-5">
        <div className="skeleton h-20 w-20" />
        <div className="flex-1">
          <div className="skeleton h-4 w-20" />
          <div className="skeleton mt-3 h-9 w-52" />
        </div>
      </div>
      <div className="skeleton mt-12 h-7 w-48" />
      <div className="skeleton mt-3 h-[7.25rem] w-[19rem] " />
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
