import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm-scroll h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/admin" className="flex min-h-11 items-baseline gap-2">
            <span className="font-display text-2xl leading-none">TaleStream</span>
            <span className="text-sm text-muted">Admin</span>
          </Link>
          <ThemeToggle />
        </div>
        {children}
      </div>
    </div>
  );
}
