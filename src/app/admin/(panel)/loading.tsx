import { SkeletonRows } from "@/components/admin/ui";

export default function Loading() {
  return (
    <div aria-busy aria-label="Loading">
      <div className="mb-6 pt-2 md:mb-8 md:pt-6">
        <div className="skeleton mb-3 h-4 w-40" />
        <div className="skeleton h-10 w-72 max-w-full" />
      </div>
      <div className="skeleton mb-4 h-11 w-full max-w-md" />
      <div className="glass overflow-hidden">
        <SkeletonRows rows={6} />
      </div>
    </div>
  );
}
